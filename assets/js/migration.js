// ========== MIGRATION MODULE ==========
// One-time converter for existing users with plain text data
// Runs before security.js initialization
// After successful migration, all legacy keys are removed

(function() {
    // Storage keys used in the original app
    const LEGACY_KEYS = {
        userName: 'moneyTracker_userName',
        customCategories: 'moneyTracker_customCategories'
    };
    
    // Pattern for user-specific keys (income, transactions, budgets)
    function getUserSpecificKey(username, type) {
        return `moneyTracker_${username}_${type}`;
    }
    
    // Check if legacy data exists
    function hasLegacyData() {
        // Check if there's any plain text data in localStorage
        const userName = localStorage.getItem(LEGACY_KEYS.userName);
        if (!userName) return false;
        
        // Check if user-specific data exists
        const income = localStorage.getItem(getUserSpecificKey(userName, 'income'));
        const transactions = localStorage.getItem(getUserSpecificKey(userName, 'transactions'));
        
        return income !== null || transactions !== null;
    }
    
    // Load all legacy data into an object
    function loadLegacyData() {
        const userName = localStorage.getItem(LEGACY_KEYS.userName);
        if (!userName) return null;
        
        const income = parseFloat(localStorage.getItem(getUserSpecificKey(userName, 'income')) || '0');
        const transactions = JSON.parse(localStorage.getItem(getUserSpecificKey(userName, 'transactions')) || '[]');
        const budgets = JSON.parse(localStorage.getItem(getUserSpecificKey(userName, 'budgets')) || '{}');
        const customCategories = JSON.parse(localStorage.getItem(LEGACY_KEYS.customCategories) || '[]');
        
        return {
            userName: userName,
            income: income,
            transactions: transactions,
            budgets: budgets,
            customCategories: customCategories
        };
    }
    
    // Clear all legacy data from localStorage
    function clearLegacyData(userName) {
        // Remove user-specific keys
        const keysToRemove = [
            getUserSpecificKey(userName, 'income'),
            getUserSpecificKey(userName, 'transactions'),
            getUserSpecificKey(userName, 'budgets')
        ];
        
        keysToRemove.forEach(key => {
            localStorage.removeItem(key);
        });
        
        // Remove global keys
        localStorage.removeItem(LEGACY_KEYS.userName);
        localStorage.removeItem(LEGACY_KEYS.customCategories);
        
        // Also remove any old dark mode preference (optional - will be recreated)
        localStorage.removeItem('moneyTracker_darkMode');
        
        console.log('Legacy data cleared for user:', userName);
    }
    
    // Show migration modal
    function showMigrationModal(onComplete) {
        // Check if modal already exists
        if (document.getElementById('migrationModal')) return;
        
        const modal = document.createElement('div');
        modal.id = 'migrationModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 340px;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <div style="font-size: 48px; margin-bottom: 12px;">🔐</div>
                    <h2 style="margin-bottom: 8px;">Protect Your Data</h2>
                    <p style="color: var(--text-secondary); font-size: 14px; margin-bottom: 20px;">
                        Set a 6-digit PIN to secure your financial information
                    </p>
                </div>
                
                <div style="margin-bottom: 16px;">
                    <input type="password" 
                           id="migrationPin" 
                           placeholder="Enter 6-digit PIN" 
                           maxlength="6" 
                           inputmode="numeric" 
                           pattern="\\d*"
                           style="text-align: center; letter-spacing: 4px; font-size: 20px; font-weight: 600; width: 100%; padding: 12px; border-radius: 12px; border: 1px solid var(--border-color); background: var(--input-bg); color: var(--text-primary);">
                </div>
                
                <div style="margin-bottom: 24px;">
                    <input type="password" 
                           id="migrationConfirmPin" 
                           placeholder="Confirm PIN" 
                           maxlength="6" 
                           inputmode="numeric" 
                           pattern="\\d*"
                           style="text-align: center; letter-spacing: 4px; font-size: 20px; font-weight: 600; width: 100%; padding: 12px; border-radius: 12px; border: 1px solid var(--border-color); background: var(--input-bg); color: var(--text-primary);">
                </div>
                
                <div class="modal-buttons" style="gap: 12px;">
                    <button class="confirm" id="migrationConfirmBtn" style="background: #10b981;">Secure My Data</button>
                </div>
                
                <div style="margin-top: 16px; padding: 12px; background: rgba(239, 68, 68, 0.1); border-radius: 12px;">
                    <p style="font-size: 12px; color: #ef4444; text-align: center; margin: 0;">
                        ⚠️ PIN cannot be recovered if forgotten. Your data will be permanently lost.
                    </p>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Show modal
        setTimeout(() => {
            modal.classList.add('show');
            document.getElementById('migrationPin').focus();
        }, 100);
        
        // Handle confirmation
        const confirmBtn = document.getElementById('migrationConfirmBtn');
        const pinInput = document.getElementById('migrationPin');
        const confirmInput = document.getElementById('migrationConfirmPin');
        
        function handleMigration() {
            const pin = pinInput.value.trim();
            const confirmPin = confirmInput.value.trim();
            
            // Validate PIN
            if (!pin || pin.length !== 6) {
                showMigrationError('PIN must be exactly 6 digits');
                return;
            }
            
            if (!/^\d+$/.test(pin)) {
                showMigrationError('PIN must contain only numbers');
                return;
            }
            
            if (pin !== confirmPin) {
                showMigrationError('PINs do not match');
                return;
            }
            
            // Disable button and show loading
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Securing...';
            
            // Load legacy data
            const legacyData = loadLegacyData();
            if (!legacyData) {
                showMigrationError('No data found to migrate');
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Secure My Data';
                return;
            }
            
            // Call security module to encrypt data
            if (window.security && window.security.createEncryptedData) {
                window.security.createEncryptedData(pin, confirmPin, legacyData)
                    .then(result => {
                        if (result.success) {
                            // Clear legacy data after successful encryption
                            clearLegacyData(legacyData.userName);
                            
                            // Close modal
                            modal.classList.remove('show');
                            setTimeout(() => {
                                modal.remove();
                            }, 300);
                            
                            // Call completion callback
                            if (onComplete) {
                                onComplete(true);
                            }
                        } else {
                            showMigrationError(result.error || 'Failed to secure data');
                            confirmBtn.disabled = false;
                            confirmBtn.textContent = 'Secure My Data';
                        }
                    })
                    .catch(error => {
                        console.error('Migration error:', error);
                        showMigrationError('An error occurred. Please try again.');
                        confirmBtn.disabled = false;
                        confirmBtn.textContent = 'Secure My Data';
                    });
            } else {
                showMigrationError('Security module not loaded');
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Secure My Data';
            }
        }
        
        function showMigrationError(message) {
            // Remove existing error
            const existingError = document.querySelector('#migrationModal .migration-error');
            if (existingError) existingError.remove();
            
            const errorDiv = document.createElement('div');
            errorDiv.className = 'migration-error';
            errorDiv.style.cssText = 'color: #ef4444; font-size: 12px; text-align: center; margin-top: 12px;';
            errorDiv.textContent = message;
            
            modal.querySelector('.modal-content').appendChild(errorDiv);
            
            // Clear input fields
            pinInput.value = '';
            confirmInput.value = '';
            pinInput.focus();
        }
        
        confirmBtn.addEventListener('click', handleMigration);
        
        // Allow Enter key to submit
        const inputs = [pinInput, confirmInput];
        inputs.forEach(input => {
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    handleMigration();
                }
            });
        });
        
        // Restrict to digits only
        inputs.forEach(input => {
            input.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/[^\d]/g, '').slice(0, 6);
                // Remove error when user starts typing
                const existingError = document.querySelector('#migrationModal .migration-error');
                if (existingError) existingError.remove();
            });
        });
    }
    
    // Main migration function - call this from script.js
    window.checkAndMigrate = function(onComplete) {
        // Check if security module is available
        if (!window.security) {
            console.error('Security module not loaded');
            if (onComplete) onComplete(false);
            return;
        }
        
        // Check if encrypted data already exists
        const hasEncrypted = window.security.hasEncryptedData();
        
        // If encrypted data exists, no migration needed
        if (hasEncrypted) {
            if (onComplete) onComplete(false); // false = no migration happened
            return;
        }
        
        // Check for legacy data
        if (hasLegacyData()) {
            console.log('Legacy data detected. Starting migration...');
            showMigrationModal(onComplete);
        } else {
            // No legacy data, continue normally
            if (onComplete) onComplete(false);
        }
    };
    
    // Helper to check if migration is needed (for debugging)
    window.isMigrationNeeded = function() {
        if (!window.security) return false;
        const hasEncrypted = window.security.hasEncryptedData();
        if (hasEncrypted) return false;
        return hasLegacyData();
    };
})();
