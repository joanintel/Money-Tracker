// ========== SECURITY MODULE ==========
// Handles all encryption, session management, and PIN security
// Uses Web Crypto API - AES-GCM 256-bit with PBKDF2 key derivation

(function() {
    // ========== PRIVATE VARIABLES ==========
    let encryptionKey = null;           // Derived key (memory only, never stored)
    let currentSalt = null;             // Salt from localStorage (base64)
    let currentIv = null;               // IV for current encryption session
    let inactivityTimer = null;
    let lastActivityTime = null;
    let isSessionActive = false;
    let lockoutEndTime = null;           // Timestamp when lockout ends
    let currentDecryptedData = null;     // Reference to current data (optional)
    
    // Storage keys
    const STORAGE_KEY = 'moneyTracker_encrypted';
    const LOCKOUT_KEY = 'moneyTracker_lockout';
    const IMPORT_LOCKOUT_KEY = 'moneyTracker_import_lockout';
    
    // Configuration
    const PIN_LENGTH = 6;
    const PBKDF2_ITERATIONS = 100000;
    const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;  // 5 minutes
    const INACTIVITY_WARNING_MS = 30 * 1000;        // 30 seconds before timeout
    const LOCKOUT_ATTEMPTS = 3;
    const LOCKOUT_DURATION_FIRST = 5 * 60 * 1000;   // 5 minutes
    const LOCKOUT_DURATION_SUBSEQUENT = 20 * 60 * 1000; // 20 minutes
    
    // ========== HELPER FUNCTIONS ==========
    function base64ToBuffer(base64) {
        return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    }
    
    function bufferToBase64(buffer) {
        return btoa(String.fromCharCode(...new Uint8Array(buffer)));
    }
    
    function generateRandomBytes(length) {
        return crypto.getRandomValues(new Uint8Array(length));
    }
    
    // ========== LOCKOUT MANAGEMENT ==========
    function getLockoutData(key = LOCKOUT_KEY) {
        const stored = sessionStorage.getItem(key);
        if (stored) {
            try {
                return JSON.parse(stored);
            } catch(e) {
                return null;
            }
        }
        return null;
    }
    
    function saveLockoutData(attempts, lockoutUntil, key = LOCKOUT_KEY) {
        sessionStorage.setItem(key, JSON.stringify({
            attempts: attempts,
            lockoutUntil: lockoutUntil
        }));
        if (key === LOCKOUT_KEY) {
            lockoutEndTime = lockoutUntil;
        }
    }
    
    function clearLockoutData(key = LOCKOUT_KEY) {
        sessionStorage.removeItem(key);
        if (key === LOCKOUT_KEY) {
            lockoutEndTime = null;
        }
    }
    
    function checkLockout(key = LOCKOUT_KEY) {
        const lockoutData = getLockoutData(key);
        if (!lockoutData || !lockoutData.lockoutUntil) {
            return { isLocked: false, remainingMs: 0 };
        }
        
        const now = Date.now();
        if (now >= lockoutData.lockoutUntil) {
            clearLockoutData(key);
            return { isLocked: false, remainingMs: 0 };
        }
        
        return {
            isLocked: true,
            remainingMs: lockoutData.lockoutUntil - now
        };
    }
    
    function recordFailedAttempt(key = LOCKOUT_KEY) {
        const lockoutData = getLockoutData(key);
        let attempts = lockoutData ? lockoutData.attempts : 0;
        attempts++;
        
        let lockoutDuration = 0;
        let lockoutUntil = null;
        
        if (attempts >= LOCKOUT_ATTEMPTS) {
            const lockoutCountKey = key === LOCKOUT_KEY ? 'moneyTracker_lockout_count' : 'moneyTracker_import_lockout_count';
            const previousLockouts = sessionStorage.getItem(lockoutCountKey) || 0;
            const isRepeated = parseInt(previousLockouts) >= 1;
            
            if (isRepeated) {
                lockoutDuration = LOCKOUT_DURATION_SUBSEQUENT;
                sessionStorage.setItem(lockoutCountKey, parseInt(previousLockouts) + 1);
            } else {
                lockoutDuration = LOCKOUT_DURATION_FIRST;
                sessionStorage.setItem(lockoutCountKey, '1');
            }
            
            lockoutUntil = Date.now() + lockoutDuration;
            attempts = 0;
        }
        
        saveLockoutData(attempts, lockoutUntil, key);
        return { attempts, lockoutUntil };
    }
    
    function resetFailedAttempts(key = LOCKOUT_KEY) {
        clearLockoutData(key);
        const lockoutCountKey = key === LOCKOUT_KEY ? 'moneyTracker_lockout_count' : 'moneyTracker_import_lockout_count';
        sessionStorage.removeItem(lockoutCountKey);
    }
    
    // ========== KEY DERIVATION (PBKDF2) ==========
    async function deriveKey(pin, salt) {
        const encoder = new TextEncoder();
        const pinBuffer = encoder.encode(pin);
        const saltBuffer = base64ToBuffer(salt);
        
        const baseKey = await crypto.subtle.importKey(
            'raw',
            pinBuffer,
            { name: 'PBKDF2' },
            false,
            ['deriveKey']
        );
        
        const key = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: saltBuffer,
                iterations: PBKDF2_ITERATIONS,
                hash: 'SHA-256'
            },
            baseKey,
            {
                name: 'AES-GCM',
                length: 256
            },
            false,
            ['encrypt', 'decrypt']
        );
        
        return key;
    }
    
    // ========== ENCRYPTION FUNCTIONS ==========
    async function encryptData(data, pin) {
        const salt = generateRandomBytes(32);
        const iv = generateRandomBytes(12);
        
        const saltBase64 = bufferToBase64(salt);
        const ivBase64 = bufferToBase64(iv);
        
        const key = await deriveKey(pin, saltBase64);
        
        const encoder = new TextEncoder();
        const dataBuffer = encoder.encode(JSON.stringify(data));
        
        const encrypted = await crypto.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            key,
            dataBuffer
        );
        
        return {
            salt: saltBase64,
            iv: ivBase64,
            ciphertext: bufferToBase64(encrypted)
        };
    }
    
    async function decryptData(encryptedBlob, pin) {
        const { salt, iv, ciphertext } = encryptedBlob;
        
        const key = await deriveKey(pin, salt);
        
        const encryptedBuffer = base64ToBuffer(ciphertext);
        const ivBuffer = base64ToBuffer(iv);
        
        try {
            const decrypted = await crypto.subtle.decrypt(
                {
                    name: 'AES-GCM',
                    iv: ivBuffer
                },
                key,
                encryptedBuffer
            );
            
            const decoder = new TextDecoder();
            const decryptedString = decoder.decode(decrypted);
            const data = JSON.parse(decryptedString);
            
            return { success: true, data, key };
        } catch (error) {
            console.error('Decryption failed:', error);
            return { success: false, error: 'Invalid PIN or corrupted data' };
        }
    }
    
    // ========== STORAGE MANAGEMENT ==========
    function getStoredBlob() {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (!stored) return null;
        
        try {
            return JSON.parse(stored);
        } catch (e) {
            return null;
        }
    }
    
    function saveStoredBlob(blob) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(blob));
    }
    
    function clearStoredBlob() {
        localStorage.removeItem(STORAGE_KEY);
    }
    
    // ========== INACTIVITY MANAGEMENT ==========
    function startInactivityTimer() {
        stopInactivityTimer();
        lastActivityTime = Date.now();
        
        inactivityTimer = setInterval(() => {
            if (!isSessionActive) return;
            
            const now = Date.now();
            const inactiveTime = now - lastActivityTime;
            
            if (inactiveTime >= INACTIVITY_TIMEOUT_MS) {
                clearSession();
                if (window.onSessionExpired) {
                    window.onSessionExpired();
                }
            } else if (inactiveTime >= INACTIVITY_TIMEOUT_MS - INACTIVITY_WARNING_MS) {
                if (window.onSessionWarning) {
                    window.onSessionWarning(Math.floor((INACTIVITY_TIMEOUT_MS - inactiveTime) / 1000));
                }
            }
        }, 10000);
    }
    
    function stopInactivityTimer() {
        if (inactivityTimer) {
            clearInterval(inactivityTimer);
            inactivityTimer = null;
        }
    }
    
    function resetInactivityTimer() {
        if (isSessionActive) {
            lastActivityTime = Date.now();
        }
    }
    
    function clearSession() {
        encryptionKey = null;
        currentSalt = null;
        currentIv = null;
        isSessionActive = false;
        currentDecryptedData = null;
        stopInactivityTimer();
    }
    
    // ========== PUBLIC API ==========
    window.security = {
        hasEncryptedData: function() {
            return getStoredBlob() !== null;
        },
        
        init: function() {
            const lockout = checkLockout();
            if (lockout.isLocked) {
                return { 
                    isLocked: true, 
                    remainingMs: lockout.remainingMs 
                };
            }
            return { isLocked: false };
        },

        createEncryptedData: async function(pin, confirmPin, data) {
            // Validate PIN
            if (!pin || pin.length !== PIN_LENGTH) {
                return { success: false, error: `PIN must be exactly ${PIN_LENGTH} digits` };
            }
            
            if (!/^\d+$/.test(pin)) {
                return { success: false, error: 'PIN must contain only digits' };
            }
            
            if (pin !== confirmPin) {
                return { success: false, error: 'PINs do not match' };
            }
            
            try {
                const encryptedBlob = await encryptData(data, pin);
                
                // Save to localStorage
                saveStoredBlob(encryptedBlob);
                
                // Derive key from PIN and the salt to start the session
                const derivedKey = await deriveKey(pin, encryptedBlob.salt);
                
                // Store the key and session data in memory
                encryptionKey = derivedKey;
                currentSalt = encryptedBlob.salt;
                currentIv = encryptedBlob.iv;
                isSessionActive = true;
                
                // Start inactivity timer
                startInactivityTimer();
                
                // RETURN THE FULL ENCRYPTED BLOB
                return { 
                    success: true,
                    salt: encryptedBlob.salt,
                    iv: encryptedBlob.iv,
                    ciphertext: encryptedBlob.ciphertext
                };
            } catch (error) {
                console.error('Encryption failed:', error);
                return { success: false, error: 'Failed to encrypt data' };
            }
        },

        // NEW: For export with separate PIN confirmation
        createEncryptedDataForExport: async function(pin, confirmPin, data) {
            // Validate PIN
            if (!pin || pin.length !== PIN_LENGTH) {
                return { success: false, error: `PIN must be exactly ${PIN_LENGTH} digits` };
            }
            
            if (!/^\d+$/.test(pin)) {
                return { success: false, error: 'PIN must contain only digits' };
            }
            
            if (pin !== confirmPin) {
                return { success: false, error: 'PINs do not match' };
            }
            
            try {
                const encryptedBlob = await encryptData(data, pin);
                return { 
                    success: true,
                    salt: encryptedBlob.salt,
                    iv: encryptedBlob.iv,
                    ciphertext: encryptedBlob.ciphertext
                };
            } catch (error) {
                console.error('Encryption failed:', error);
                return { success: false, error: 'Failed to encrypt data' };
            }
        },
        
        verifyAndDecrypt: async function(pin) {
            // Check lockout first
            const lockout = checkLockout();
            if (lockout.isLocked) {
                return {
                    success: false,
                    isLocked: true,
                    remainingMs: lockout.remainingMs,
                    error: 'Too many failed attempts. Account is locked.'
                };
            }
            
            const storedBlob = getStoredBlob();
            if (!storedBlob) {
                return { success: false, error: 'No encrypted data found' };
            }
            
            const result = await decryptData(storedBlob, pin);
            
            if (result.success) {
                // Successful decryption
                encryptionKey = result.key;
                currentSalt = storedBlob.salt;
                currentIv = storedBlob.iv;
                isSessionActive = true;
                resetFailedAttempts();
                
                // Start inactivity timer
                startInactivityTimer();
                
                return {
                    success: true,
                    data: result.data
                };
            } else {
                // Failed attempt
                const attemptResult = recordFailedAttempt();
                const lockoutStatus = checkLockout();
                
                if (lockoutStatus.isLocked) {
                    return {
                        success: false,
                        isLocked: true,
                        remainingMs: lockoutStatus.remainingMs,
                        error: `Too many failed attempts. Try again in ${Math.ceil(lockoutStatus.remainingMs / 60000)} minutes.`
                    };
                }
                
                return {
                    success: false,
                    error: 'Incorrect PIN',
                    attemptsRemaining: LOCKOUT_ATTEMPTS - (attemptResult.attempts || 0)
                };
            }
        },
        
        // FIXED: Added lockout tracking for import attempts
        verifyAndDecryptForImport: async function(encryptedBlob, pin) {
            // Check import lockout first (separate from main app lockout)
            const lockout = checkLockout(IMPORT_LOCKOUT_KEY);
            if (lockout.isLocked) {
                return {
                    success: false,
                    isLocked: true,
                    remainingMs: lockout.remainingMs,
                    error: `Too many failed import attempts. Try again in ${Math.ceil(lockout.remainingMs / 60000)} minutes.`
                };
            }
            
            try {
                const result = await decryptData(encryptedBlob, pin);
                if (result.success) {
                    // Successful decryption - reset failed attempts for import
                    resetFailedAttempts(IMPORT_LOCKOUT_KEY);
                    return {
                        success: true,
                        data: result.data
                    };
                } else {
                    // Failed attempt - record it
                    const attemptResult = recordFailedAttempt(IMPORT_LOCKOUT_KEY);
                    const lockoutStatus = checkLockout(IMPORT_LOCKOUT_KEY);
                    
                    if (lockoutStatus.isLocked) {
                        return {
                            success: false,
                            isLocked: true,
                            remainingMs: lockoutStatus.remainingMs,
                            error: `Too many failed attempts. Try again in ${Math.ceil(lockoutStatus.remainingMs / 60000)} minutes.`
                        };
                    }
                    
                    return { 
                        success: false, 
                        error: 'Incorrect PIN',
                        attemptsRemaining: LOCKOUT_ATTEMPTS - (attemptResult.attempts || 0)
                    };
                }
            } catch (error) {
                return { success: false, error: error.message };
            }
        },
        
        saveData: async function(data) {
            if (!encryptionKey || !currentSalt || !currentIv) {
                return { success: false, error: 'No active session' };
            }
            
            try {
                const encoder = new TextEncoder();
                const dataBuffer = encoder.encode(JSON.stringify(data));
                const ivBuffer = base64ToBuffer(currentIv);
                
                const encrypted = await crypto.subtle.encrypt(
                    {
                        name: 'AES-GCM',
                        iv: ivBuffer
                    },
                    encryptionKey,
                    dataBuffer
                );
                
                const encryptedBlob = {
                    salt: currentSalt,
                    iv: currentIv,
                    ciphertext: bufferToBase64(encrypted)
                };
                
                saveStoredBlob(encryptedBlob);
                currentDecryptedData = data;
                
                return { success: true };
            } catch (error) {
                console.error('Save failed:', error);
                return { success: false, error: 'Failed to save data' };
            }
        },
        
        clearSession: function() {
            clearSession();
        },
        
        resetTimer: function() {
            if (isSessionActive) {
                resetInactivityTimer();
            }
        },
        
        isSessionActive: function() {
            return isSessionActive && encryptionKey !== null;
        },
        
        getLockoutStatus: function() {
            return checkLockout();
        },
        
        isSupported: function() {
            return typeof crypto !== 'undefined' && 
                   typeof crypto.subtle !== 'undefined' &&
                   typeof crypto.getRandomValues !== 'undefined';
        },
        
        getRemainingLockoutSeconds: function() {
            const lockout = checkLockout();
            if (lockout.isLocked) {
                return Math.ceil(lockout.remainingMs / 1000);
            }
            return 0;
        }
    };
    
    // ========== EVENT LISTENERS ==========
    const userEvents = ['click', 'touchstart', 'keypress', 'scroll', 'input'];
    function bindUserEvents() {
        userEvents.forEach(eventType => {
            document.addEventListener(eventType, () => {
                if (window.security && window.security.resetTimer) {
                    window.security.resetTimer();
                }
            });
        });
    }
    
    window.addEventListener('beforeunload', function() {
        if (window.security && window.security.clearSession) {
            window.security.clearSession();
        }
    });
    
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindUserEvents);
    } else {
        bindUserEvents();
    }
})();
