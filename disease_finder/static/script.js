document.addEventListener('DOMContentLoaded', () => {
    const analyzeBtn = document.getElementById('analyze-btn');
    const symptomsInput = document.getElementById('symptoms-input');
    const resultSection = document.getElementById('result-section');
    const resultContent = document.getElementById('result-content');
    const btnText = document.querySelector('.btn-text');
    const loader = document.querySelector('.loader');
    const languageSelect = document.getElementById('language-select');
    const micBtn = document.getElementById('mic-btn');
    const recordingStatus = document.getElementById('recording-status');
    const readAloudBtn = document.getElementById('read-aloud-btn');
    const readAloudControls = document.getElementById('read-aloud-controls');

    let currentAudio = null;
    let isSpeaking = false;

    if (readAloudBtn) {
        readAloudBtn.addEventListener('click', async () => {
            if (isSpeaking && currentAudio) {
                currentAudio.pause();
                isSpeaking = false;
                readAloudBtn.classList.remove('playing');
                return;
            }

            const textToRead = resultContent.innerText;
            if (!textToRead) return;

            readAloudBtn.classList.add('playing');
            isSpeaking = true;

            const selectedOption = languageSelect.options[languageSelect.selectedIndex];
            let lang = selectedOption.getAttribute('data-lang') || 'en-US';
            const voiceSelect = document.getElementById('voice-select');
            if (voiceSelect && voiceSelect.value) {
                lang = voiceSelect.value;
            }

            try {
                const response = await fetch('/tts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: textToRead, language: lang })
                });

                if (!response.ok) throw new Error('TTS failed');

                const blob = await response.blob();
                const audioUrl = URL.createObjectURL(blob);
                
                if (currentAudio) {
                    currentAudio.pause();
                }
                
                currentAudio = new Audio(audioUrl);
                
                currentAudio.onended = () => {
                    isSpeaking = false;
                    readAloudBtn.classList.remove('playing');
                };

                currentAudio.onerror = (e) => {
                    console.error('Audio object error:', e);
                    isSpeaking = false;
                    readAloudBtn.classList.remove('playing');
                };

                currentAudio.play().catch(e => {
                    console.error('Play error:', e);
                    alert('Playback error: ' + e.message + '\n\nPlease ensure your volume is up and you have allowed audio playback for this site.');
                    isSpeaking = false;
                    readAloudBtn.classList.remove('playing');
                });
            } catch (err) {
                console.error(err);
                isSpeaking = false;
                readAloudBtn.classList.remove('playing');
                alert('Could not generate speech: ' + err.message);
            }
        });
    }

    // Speech Recognition Setup
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition = null;
    let isRecording = false;

    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        
        recognition.onstart = () => {
            isRecording = true;
            micBtn.classList.add('recording');
            recordingStatus.classList.remove('hidden');
        };

        recognition.onresult = (event) => {
            let finalTranscript = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript + ' ';
                }
            }
            if (finalTranscript) {
                symptomsInput.value += (symptomsInput.value ? ' ' : '') + finalTranscript.trim();
            }
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error', event.error);
            stopRecording();
            if (event.error === 'not-allowed') {
                alert('Microphone access was denied. Please allow microphone access to use voice input.');
            }
        };

        recognition.onend = () => {
            if (isRecording) {
                // If it ended unexpectedly, maybe try restarting or just stop.
                stopRecording();
            }
        };
    } else {
        micBtn.style.display = 'none'; // Hide mic if not supported
    }

    function startRecording() {
        if (!recognition) return;
        try {
            // Set language based on dropdown selection
            const selectedOption = languageSelect.options[languageSelect.selectedIndex];
            recognition.lang = selectedOption.getAttribute('data-lang') || 'en-US';
            
            recognition.start();
        } catch (e) {
            console.error(e);
        }
    }

    function stopRecording() {
        if (!recognition) return;
        isRecording = false;
        micBtn.classList.remove('recording');
        recordingStatus.classList.add('hidden');
        recognition.stop();
    }

    micBtn.addEventListener('click', () => {
        if (isRecording) {
            stopRecording();
        } else {
            startRecording();
        }
    });

    analyzeBtn.addEventListener('click', async () => {
        const symptoms = symptomsInput.value.trim();
        const language = languageSelect.value;
        
        if (!symptoms) {
            alert('Please enter or speak your symptoms first.');
            return;
        }

        // Set Loading State
        analyzeBtn.disabled = true;
        btnText.classList.add('hidden');
        loader.classList.remove('hidden');
        resultSection.classList.add('hidden');
        resultContent.innerHTML = ''; // Clear previous results
        if (readAloudControls) readAloudControls.style.display = 'none';

        if (currentAudio && isSpeaking) {
            currentAudio.pause();
            isSpeaking = false;
            readAloudBtn.classList.remove('playing');
        }
        
        if (isRecording) stopRecording();
        
        try {
            const response = await fetch('/predict', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ 
                    symptoms: symptoms,
                    language: language
                })
            });

            if (!response.ok) {
                throw new Error('Network response was not ok');
            }

            // Show result section immediately
            resultSection.classList.remove('hidden');
            resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            
            // Auto-select a voice matching the main language dropdown
            const voiceSelect = document.getElementById('voice-select');
            if (voiceSelect && languageSelect.selectedIndex >= 0) {
                const targetLang = languageSelect.options[languageSelect.selectedIndex].getAttribute('data-lang');
                if (targetLang) {
                    const shortLang = targetLang.split('-')[0];
                    for (let i = 0; i < voiceSelect.options.length; i++) {
                        if (voiceSelect.options[i].value === shortLang) {
                            voiceSelect.selectedIndex = i;
                            break;
                        }
                    }
                } else if (languageSelect.value === 'English') {
                    voiceSelect.value = 'en';
                }
            }
            
            if (readAloudControls) readAloudControls.style.display = 'flex';

            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let markdownText = '';

            // Read the stream
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                
                const chunk = decoder.decode(value, { stream: true });
                markdownText += chunk;
                
                // Parse markdown in real-time
                resultContent.innerHTML = marked.parse(markdownText);
            }

        } catch (error) {
            console.error('Error:', error);
            alert('An error occurred while analyzing symptoms. Please try again.');
        } finally {
            // Reset Loading State
            analyzeBtn.disabled = false;
            btnText.classList.remove('hidden');
            loader.classList.add('hidden');
        }
    });
});
