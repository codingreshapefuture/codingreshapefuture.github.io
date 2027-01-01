document.addEventListener('DOMContentLoaded', () => {
    // 1. Mobile Menu Toggle
    const navToggle = document.getElementById('nav-toggle');
    const navLinks = document.getElementById('nav-links');
    const navbar = document.getElementById('navbar');

    if (navToggle && navLinks) {
        navToggle.addEventListener('click', () => {
            navLinks.classList.toggle('mobile-active');
            navbar.classList.toggle('mobile-active');
            const icon = navToggle.querySelector('i');
            if (icon) {
                icon.classList.toggle('fa-bars');
                icon.classList.toggle('fa-xmark');
            }
        });

        // Close mobile menu when clicking a link
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', () => {
                navLinks.classList.remove('mobile-active');
                navbar.classList.remove('mobile-active');
                const icon = navToggle.querySelector('i');
                if (icon) {
                    icon.classList.add('fa-bars');
                    icon.classList.remove('fa-xmark');
                }
            });
        });
    }

    // 2. Navbar Scroll Effect & Scroll Spy
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
        highlightNavLink();
    });

    const sections = document.querySelectorAll('section, header');
    const navItems = document.querySelectorAll('.nav-link');

    function highlightNavLink() {
        let scrollPosition = window.scrollY + 100;

        sections.forEach(section => {
            const top = section.offsetTop;
            const height = section.offsetHeight;
            const id = section.getAttribute('id');

            if (scrollPosition >= top && scrollPosition < top + height) {
                navItems.forEach(item => {
                    item.classList.remove('active');
                    if (item.getAttribute('href') === `#${id}`) {
                        item.classList.add('active');
                    }
                });
            }
        });
    }

    // 3. Scroll Reveal Animations (Intersection Observer)
    const revealTargetSection = (hash) => {
        if (!hash || !hash.startsWith('#') || hash === '#') return;
        try {
            const targetSection = document.querySelector(hash);
            if (targetSection) {
                targetSection.querySelectorAll('.reveal').forEach(el => {
                    el.classList.add('active');
                });
            }
        } catch (e) {
            console.error("Error revealing target section:", e);
        }
    };

    const revealElements = document.querySelectorAll('.reveal');
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target); // Animates once
            }
        });
    }, {
        threshold: 0.05,
        rootMargin: '0px 0px -20px 0px'
    });

    revealElements.forEach(element => {
        revealObserver.observe(element);
    });

    // Immediately reveal elements if arriving via hash link or hash changes
    revealTargetSection(window.location.hash);
    window.addEventListener('hashchange', () => {
        revealTargetSection(window.location.hash);
    });

    // Also trigger on local hash link clicks
    document.querySelectorAll('a[href^="#"]').forEach(link => {
        link.addEventListener('click', () => {
            revealTargetSection(link.getAttribute('href'));
        });
    });

    // 4. Statistics Counter Animation
    const statNumbers = document.querySelectorAll('.stat-counter');
    const animateCounters = (element) => {
        const target = parseInt(element.getAttribute('data-target'), 10);
        const prefix = element.getAttribute('data-prefix') || '';
        const suffix = element.getAttribute('data-suffix') || '';
        const duration = 1500; // 1.5 seconds
        const startTime = performance.now();
        
        const updateCounter = (now) => {
            const progress = Math.min((now - startTime) / duration, 1);
            const current = Math.floor(progress * target);
            element.textContent = prefix + current + suffix;
            if (progress < 1) {
                requestAnimationFrame(updateCounter);
            } else {
                element.textContent = prefix + target + suffix;
            }
        };
        requestAnimationFrame(updateCounter);
    };

    const manifestoSection = document.getElementById('manifesto');
    if (manifestoSection) {
        const statsObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    statNumbers.forEach(num => animateCounters(num));
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.15 });
        
        statsObserver.observe(manifestoSection);
    }

    // 5. Collaboration Form Submission (delivered to the CRF marketing inbox)
    const CONTACT_EMAIL = 'marketting@crfnetwork.com';
    const colForm = document.getElementById('collaboration-form');
    if (colForm) {
        const formStatus = document.getElementById('form-status');

        colForm.addEventListener('submit', (e) => {
            e.preventDefault();

            const name = document.getElementById('name').value.trim();
            const email = document.getElementById('email').value.trim();
            const field = document.getElementById('field').value.trim();
            const message = document.getElementById('message').value.trim();

            const subject = `[CRF] Đăng ký đồng hành - ${name} (${field})`;
            const body = [
                `Họ và tên: ${name}`,
                `Email: ${email}`,
                `Lĩnh vực: ${field}`,
                '',
                'Chia sẻ:',
                message,
                '',
                // Lưu lại lần đồng ý ngay trong email: nội dung và bản chính sách đang áp dụng
                'Tôi đồng ý để CRF dùng thông tin trên để trả lời và trao đổi về việc hợp tác, theo https://www.crfnetwork.com/privacy-policy/'
            ].join('\n');

            // Hand the request to the visitor's mail client, pre-addressed to CRF
            window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

            if (formStatus) {
                formStatus.textContent = `Đã mở ứng dụng email với nội dung điền sẵn, gửi tới ${CONTACT_EMAIL}. Nếu ứng dụng không mở, hãy nhắn tin cho fanpage CRF hoặc email trực tiếp cho chúng tôi.`;
                formStatus.classList.add('is-visible');
            }
        });
    }

    // 6. Course Tabs Filter Logic
    const courseTabs = document.querySelectorAll('.course-tab');
    const courseCards = document.querySelectorAll('.course-card');

    if (courseTabs.length > 0 && courseCards.length > 0) {
        courseTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                // Toggle active state
                courseTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');

                // Filter logic
                const filter = tab.getAttribute('data-filter');

                courseCards.forEach(card => {
                    const category = card.getAttribute('data-category');
                    if (filter === 'all' || category === filter) {
                        card.classList.remove('hide');
                    } else {
                        card.classList.add('hide');
                    }
                });
            });
        });
    }
});
