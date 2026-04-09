// ========== WALKTHROUGH / ONBOARDING MODULE ==========
// Self-contained - no conflicts with main app

(function() {
    // Storage key for tracking if user has seen walkthrough
    const WALKTHROUGH_KEY = 'moneyTracker_hasSeenWalkthrough';
    
    // Walkthrough slides data
    const slides = [
        {
            icon: '💰',
            title: 'Welcome to Money Tracker!',
            description: 'Your personal finance companion. Track income, manage expenses, and reach your savings goals.',
            highlight: null,
            list: null
        },
        {
            icon: '➕',
            title: 'Track Your Income',
            description: 'Tap the green button to record salary, gifts, or any money coming in.',
            highlight: {
                text: '📍 Tap the green "Add Money" button to add income',
                badge: '🟢 Add Money Button'
            },
            list: null
        },
        {
            icon: '➖',
            title: 'Track Your Spending',
            description: 'Tap the red button for purchases, bills, or daily expenses.',
            highlight: {
                text: '📍 Tap the red "Spend Money" button to record expenses',
                badge: '🔴 Spend Money Button'
            },
            list: null
        },
        {
            icon: '✨',
            title: 'Smart Insights',
            description: 'Your dashboard shows 4 key insights to help you understand your finances:',
            highlight: null,
            list: [
                { icon: '🏆', text: '<strong>Top Categories</strong> - Your biggest spending areas this week' },
                { icon: '📊', text: '<strong>Spending vs Income</strong> - Smart tips based on your habits' },
                { icon: '📅', text: '<strong>Today\'s Spending</strong> - Quick view of today\'s expenses' },
                { icon: '🎯', text: '<strong>Budget Status</strong> - How you\'re tracking against your limits' }
            ],
            note: 'Tap any insight card to see more details!'
        },
        {
            icon: '🎯',
            title: 'Set Spending Limits',
            description: 'Create budgets to control your spending:',
            highlight: {
                text: 'Menu (⋮) → Budget → Set Budget',
                badge: 'How to set a budget'
            },
            list: [
                { icon: '📊', text: 'See progress bars for each category' },
                { icon: '🟡', text: 'Yellow = 80% of budget used' },
                { icon: '🔴', text: 'Red = Budget exceeded' }
            ]
        },
        {
            icon: '⋮',
            title: 'More Features',
            description: 'Tap the three dots (⋮) in the top-right to access:',
            highlight: null,
            list: [
                { icon: '📊', text: '<strong>Statistics</strong> - Charts, date filters, spending analysis' },
                { icon: '🌙', text: '<strong>Dark Mode</strong> - Easy on the eyes' },
                { icon: '📤', text: '<strong>Export/Import</strong> - Backup your data' },
                { icon: '📂', text: '<strong>Manage Categories</strong> - Create or delete custom categories' }
            ]
        },
        {
            icon: '🎉',
            title: 'Ready to Track!',
            description: 'You\'re all set! Start adding your first transaction to see your balance and insights update.',
            highlight: null,
            list: null,
            isFinal: true
        }
    ];
    
    let currentSlide = 0;
    let walkthroughModal = null;
    
    // Create the walkthrough modal DOM elements
    function createWalkthroughModal() {
        const modal = document.createElement('div');
        modal.className = 'walkthrough-modal';
        modal.id = 'walkthroughModal';
        
        modal.innerHTML = `
            <div class="walkthrough-container">
                <div class="walkthrough-progress">
                    <div class="walkthrough-progress-fill"></div>
                </div>
                <button class="walkthrough-btn-skip" id="walkthroughSkipBtn">Skip</button>
                <button class="walkthrough-btn-back" id="walkthroughBackBtn" style="display: none;">← Back</button>
                <div class="walkthrough-slides" id="walkthroughSlides"></div>
                <div class="walkthrough-dots" id="walkthroughDots"></div>
                <div class="walkthrough-buttons">
                    <button class="walkthrough-btn walkthrough-btn-primary" id="walkthroughNextBtn">Next</button>
                </div>
            </div>
        `;
        
        return modal;
    }
    
    // Render a single slide
    function renderSlide(slide, index) {
        const isActive = index === currentSlide;
        
        let highlightHtml = '';
        if (slide.highlight) {
            highlightHtml = `
                <div class="walkthrough-highlight">
                    <div class="walkthrough-highlight-text">${slide.highlight.text}</div>
                    <span class="walkthrough-highlight-badge">${slide.highlight.badge}</span>
                </div>
            `;
        }
        
        let listHtml = '';
        if (slide.list) {
            listHtml = '<div class="walkthrough-list">';
            slide.list.forEach(item => {
                listHtml += `
                    <div class="walkthrough-list-item">
                        <div class="walkthrough-list-icon">${item.icon}</div>
                        <div class="walkthrough-list-text">${item.text}</div>
                    </div>
                `;
            });
            listHtml += '</div>';
        }
        
        let noteHtml = '';
        if (slide.note) {
            noteHtml = `<div style="font-size: 12px; color: var(--text-secondary); margin-top: 12px; font-style: italic;">💡 ${slide.note}</div>`;
        }
        
        return `
            <div class="walkthrough-slide ${isActive ? 'active' : ''}" data-slide="${index}">
                <div class="walkthrough-icon">${slide.icon}</div>
                <h2 class="walkthrough-title">${slide.title}</h2>
                <p class="walkthrough-description">${slide.description}</p>
                ${highlightHtml}
                ${listHtml}
                ${noteHtml}
            </div>
        `;
    }
    
    // Render all slides and navigation
    function renderWalkthrough() {
        const slidesContainer = document.getElementById('walkthroughSlides');
        const dotsContainer = document.getElementById('walkthroughDots');
        
        if (!slidesContainer || !dotsContainer) return;
        
        // Render slides
        let slidesHtml = '';
        slides.forEach((slide, index) => {
            slidesHtml += renderSlide(slide, index);
        });
        slidesContainer.innerHTML = slidesHtml;
        
        // Render dots
        let dotsHtml = '';
        slides.forEach((_, index) => {
            dotsHtml += `<div class="walkthrough-dot ${index === currentSlide ? 'active' : ''}" data-dot="${index}"></div>`;
        });
        dotsContainer.innerHTML = dotsHtml;
        
        // Update progress bar
        updateProgress();
        
        // Update back button visibility
        updateBackButton();
        
        // Update next button text on final slide
        updateNextButton();
    }
    
    function updateProgress() {
        const progressFill = document.querySelector('.walkthrough-progress-fill');
        if (progressFill) {
            const percent = ((currentSlide + 1) / slides.length) * 100;
            progressFill.style.width = `${percent}%`;
        }
    }
    
    function updateBackButton() {
        const backBtn = document.getElementById('walkthroughBackBtn');
        if (backBtn) {
            backBtn.style.display = currentSlide === 0 ? 'none' : 'flex';
        }
    }
    
    function updateNextButton() {
        const nextBtn = document.getElementById('walkthroughNextBtn');
        if (nextBtn) {
            const isFinal = slides[currentSlide]?.isFinal === true || currentSlide === slides.length - 1;
            nextBtn.textContent = isFinal ? 'Get Started' : 'Next';
        }
    }
    
    function goToSlide(index) {
        if (index < 0 || index >= slides.length) return;
        
        currentSlide = index;
        
        // Update slide visibility
        const allSlides = document.querySelectorAll('.walkthrough-slide');
        allSlides.forEach((slide, i) => {
            if (i === currentSlide) {
                slide.classList.add('active');
            } else {
                slide.classList.remove('active');
            }
        });
        
        // Update dots
        const dots = document.querySelectorAll('.walkthrough-dot');
        dots.forEach((dot, i) => {
            if (i === currentSlide) {
                dot.classList.add('active');
            } else {
                dot.classList.remove('active');
            }
        });
        
        updateProgress();
        updateBackButton();
        updateNextButton();
    }
    
    function nextSlide() {
        const isFinal = slides[currentSlide]?.isFinal === true || currentSlide === slides.length - 1;
        
        if (isFinal) {
            completeWalkthrough();
        } else {
            goToSlide(currentSlide + 1);
        }
    }
    
    function prevSlide() {
        goToSlide(currentSlide - 1);
    }
    
    function completeWalkthrough() {
        // Save to localStorage that user has seen walkthrough
        localStorage.setItem(WALKTHROUGH_KEY, 'true');
        
        // Close modal
        if (walkthroughModal) {
            walkthroughModal.classList.remove('show');
            
            // Remove modal from DOM after animation
            setTimeout(() => {
                if (walkthroughModal && walkthroughModal.parentNode) {
                    walkthroughModal.parentNode.removeChild(walkthroughModal);
                }
            }, 300);
        }
    }
    
    function skipWalkthrough() {
        completeWalkthrough();
    }
    
    function bindEvents() {
        const nextBtn = document.getElementById('walkthroughNextBtn');
        const skipBtn = document.getElementById('walkthroughSkipBtn');
        const backBtn = document.getElementById('walkthroughBackBtn');
        const dotsContainer = document.getElementById('walkthroughDots');
        
        if (nextBtn) {
            nextBtn.addEventListener('click', nextSlide);
        }
        
        if (skipBtn) {
            skipBtn.addEventListener('click', skipWalkthrough);
        }
        
        if (backBtn) {
            backBtn.addEventListener('click', prevSlide);
        }
        
        if (dotsContainer) {
            dotsContainer.addEventListener('click', (e) => {
                const dot = e.target.closest('.walkthrough-dot');
                if (dot && dot.dataset.dot) {
                    const index = parseInt(dot.dataset.dot);
                    goToSlide(index);
                }
            });
        }
        
        // Close modal when clicking outside
        if (walkthroughModal) {
            walkthroughModal.addEventListener('click', (e) => {
                if (e.target === walkthroughModal) {
                    skipWalkthrough();
                }
            });
        }
    }
    
    // Public function to show walkthrough
    function showWalkthrough() {
        // Check if user has already seen walkthrough
        const hasSeen = localStorage.getItem(WALKTHROUGH_KEY);
        if (hasSeen === 'true') {
            return;
        }
        
        // Don't show if modal already exists
        if (walkthroughModal && walkthroughModal.parentNode) {
            return;
        }
        
        // Check if app is in a locked state (security session not active)
        // This prevents walkthrough from showing during PIN entry
        if (window.security && window.security.hasEncryptedData && window.security.hasEncryptedData()) {
            // If there's encrypted data but no active session, don't show walkthrough
            if (!window.security.isSessionActive || !window.security.isSessionActive()) {
                return;
            }
        }
        
        // Create and append modal
        walkthroughModal = createWalkthroughModal();
        document.body.appendChild(walkthroughModal);
        
        // Reset to first slide
        currentSlide = 0;
        
        // Render content
        renderWalkthrough();
        
        // Bind events
        bindEvents();
        
        // Show modal
        setTimeout(() => {
            walkthroughModal.classList.add('show');
        }, 100);
    }
    
    // Expose function globally so main app can call it
    window.showWalkthrough = showWalkthrough;
})();
