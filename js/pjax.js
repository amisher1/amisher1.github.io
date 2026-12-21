(function () {
    'use strict';

    if (!window.fetch || !window.history || !window.history.pushState || !window.DOMParser || !window.URL) {
        return;
    }

    var progressBar = document.getElementById('gal-pjax-progress');
    var activeController = null;
    var requestSequence = 0;
    var restoringScroll = false;
    var scrollFrame = null;
    var loadingHideTimer = null;
    var currentPage = {
        pathname: window.location.pathname,
        search: window.location.search
    };

    function getBodyContainer() {
        return document.getElementById('gal-body');
    }

    function saveScrollPosition() {
        if (restoringScroll) return;
        var state = Object.assign({}, window.history.state || {});
        state.galScrollY = window.scrollY || window.pageYOffset || 0;
        try {
            window.history.replaceState(state, '', window.location.href);
        } catch (error) {
            // 某些本地预览环境不允许修改 history state，忽略即可。
        }
    }

    function showLoading() {
        window.clearTimeout(loadingHideTimer);
        if (progressBar) {
            progressBar.classList.remove('is-complete');
            progressBar.classList.add('is-loading');
            progressBar.setAttribute('aria-hidden', 'false');
        }
        var bodyContainer = getBodyContainer();
        if (bodyContainer) bodyContainer.classList.add('is-pjax-loading');
    }

    function hideLoading() {
        var bodyContainer = getBodyContainer();
        if (bodyContainer) bodyContainer.classList.remove('is-pjax-loading');
        if (!progressBar) return;

        progressBar.classList.remove('is-loading');
        progressBar.classList.add('is-complete');
        progressBar.setAttribute('aria-hidden', 'true');
        loadingHideTimer = window.setTimeout(function () {
            progressBar.classList.remove('is-complete');
        }, 450);
    }

    function closeMobileNavigation() {
        var openMenu = document.querySelector('#gal-header .navbar-collapse.in');
        if (!openMenu) return;

        if (window.jQuery && window.jQuery.fn && window.jQuery.fn.collapse) {
            window.jQuery(openMenu).collapse('hide');
        } else {
            openMenu.classList.remove('in');
            openMenu.setAttribute('aria-expanded', 'false');
        }
    }

    function updateNavigation(url) {
        var pathname = url.pathname;
        var items = document.querySelectorAll('#menu-gal > li');
        Array.prototype.forEach.call(items, function (item) {
            var menuUrl = item.getAttribute('data-menu-url') || '';
            var normalized = '/' + menuUrl.replace(/^\/+|\/+$/g, '');
            var isCurrent = menuUrl === '/'
                ? pathname === '/' || pathname === '/index.html'
                : pathname.indexOf(normalized) === 0;
            item.classList.toggle('current', isCurrent);
        });
    }

    function activateScripts(container) {
        var scripts = Array.prototype.slice.call(container.querySelectorAll('script'));
        scripts.forEach(function (oldScript) {
            var newScript = document.createElement('script');
            Array.prototype.forEach.call(oldScript.attributes, function (attribute) {
                newScript.setAttribute(attribute.name, attribute.value);
            });
            if (!oldScript.src) {
                newScript.textContent = oldScript.textContent;
            }
            oldScript.parentNode.replaceChild(newScript, oldScript);
        });
    }

    function scrollToHash(hash, fallbackY) {
        if (hash) {
            var elementId = hash.slice(1);
            try {
                elementId = decodeURIComponent(elementId);
            } catch (error) {
                // 保留原始 hash 文本。
            }
            var target = elementId ? document.getElementById(elementId) : null;
            if (target) {
                target.scrollIntoView({ block: 'start' });
                return;
            }
        }
        window.scrollTo(0, fallbackY || 0);
    }

    function restoreScrollPosition(target, requestedY) {
        restoringScroll = true;
        if (target.hash) {
            scrollToHash(target.hash, requestedY);
        } else {
            window.scrollTo(0, requestedY || 0);
        }
        window.setTimeout(function () {
            restoringScroll = false;
        }, 0);
    }

    function finishNavigation(importedBody, target, options) {
        currentPage.pathname = target.pathname;
        currentPage.search = target.search;
        updateNavigation(target);

        if (window.AOS && typeof window.AOS.refreshHard === 'function') {
            window.AOS.refreshHard();
        }

        document.dispatchEvent(new CustomEvent('gal:page-loaded', {
            detail: {
                root: importedBody,
                url: target.href,
                isInitial: false
            }
        }));

        restoreScrollPosition(target, options.scrollY);
        hideLoading();
    }

    function navigate(requestedUrl, options) {
        options = Object.assign({ push: true, replace: false, scrollY: 0 }, options || {});
        var target;
        try {
            target = new URL(requestedUrl, window.location.href);
        } catch (error) {
            window.location.href = requestedUrl;
            return;
        }

        if (target.origin !== window.location.origin) {
            window.location.href = target.href;
            return;
        }

        if (activeController) activeController.abort();
        var controller = typeof window.AbortController === 'function' ? new AbortController() : null;
        activeController = controller;
        var requestId = ++requestSequence;

        if (options.push) {
            saveScrollPosition();
        }

        showLoading();
        closeMobileNavigation();

        var fetchOptions = {
            credentials: 'same-origin',
            headers: {
                'X-Requested-With': 'gal-pjax'
            }
        };
        if (controller) fetchOptions.signal = controller.signal;

        window.fetch(target.href, fetchOptions)
            .then(function (response) {
                if (!response.ok) throw new Error('页面请求失败：' + response.status);
                var contentType = response.headers.get('content-type') || '';
                if (contentType && contentType.indexOf('text/html') === -1) {
                    throw new Error('目标不是 HTML 页面');
                }
                return response.text().then(function (html) {
                    return {
                        html: html,
                        finalUrl: response.url || target.href
                    };
                });
            })
            .then(function (result) {
                if (requestId !== requestSequence) return;

                var finalUrl = new URL(result.finalUrl, window.location.href);
                var nextDocument = new DOMParser().parseFromString(result.html, 'text/html');
                var nextBody = nextDocument.getElementById('gal-body');
                var currentBody = getBodyContainer();
                if (!nextBody || !currentBody) {
                    throw new Error('返回页面缺少正文容器');
                }

                var importedBody = document.importNode(nextBody, true);
                currentBody.replaceWith(importedBody);
                activateScripts(importedBody);
                document.title = nextDocument.title;

                if (options.push) {
                    window.history.pushState({ galScrollY: 0, galPjax: true }, '', finalUrl.href);
                } else if (options.replace) {
                    window.history.replaceState({ galScrollY: 0, galPjax: true }, '', finalUrl.href);
                }

                finishNavigation(importedBody, finalUrl, options);
            })
            .catch(function (error) {
                if (error && error.name === 'AbortError') return;
                hideLoading();
                window.location.href = target.href;
            });
    }

    document.addEventListener('click', function (event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }

        var anchor = event.target.closest ? event.target.closest('a[href]') : null;
        if (!anchor) return;
        if (anchor.hasAttribute('download') || anchor.getAttribute('data-pjax') === 'false') return;
        if (anchor.target && anchor.target !== '_self') return;

        var href = anchor.getAttribute('href');
        if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(href)) return;

        var target = new URL(anchor.href, window.location.href);
        if (target.origin !== window.location.origin) return;

        // 同一页面的锚点继续交给浏览器处理，不重新请求页面。
        if (target.pathname === window.location.pathname && target.search === window.location.search) return;

        event.preventDefault();
        navigate(target.href, { push: true });
    });

    document.addEventListener('submit', function (event) {
        if (event.defaultPrevented) return;
        var form = event.target;
        if (!form || form.tagName !== 'FORM') return;

        var method = (form.getAttribute('method') || 'get').toLowerCase();
        if (method !== 'get') return;
        if (form.target && form.target !== '_self') return;
        if (form.getAttribute('data-pjax') === 'false') return;

        var action = new URL(form.getAttribute('action') || window.location.href, window.location.href);
        if (action.origin !== window.location.origin) return;

        var params = new URLSearchParams();
        new FormData(form).forEach(function (value, key) {
            if (typeof value === 'string') params.append(key, value);
        });

        if (form.id === 'search-form' && !(params.get('s') || '').trim()) {
            event.preventDefault();
            var input = form.querySelector('input[name="s"]');
            if (input) input.focus();
            return;
        }

        action.search = params.toString();
        event.preventDefault();
        navigate(action.href, { push: true });
    });

    window.addEventListener('popstate', function (event) {
        var target = new URL(window.location.href);
        var state = event.state || {};

        if (target.pathname === currentPage.pathname && target.search === currentPage.search) {
            restoreScrollPosition(target, state.galScrollY);
            return;
        }

        navigate(target.href, {
            push: false,
            replace: false,
            scrollY: typeof state.galScrollY === 'number' ? state.galScrollY : 0
        });
    });

    window.addEventListener('scroll', function () {
        if (restoringScroll || scrollFrame) return;
        scrollFrame = window.requestAnimationFrame(function () {
            scrollFrame = null;
            saveScrollPosition();
        });
    }, { passive: true });

    // 暴露给调试和后续页面脚本使用。
    window.galPjax = {
        navigate: navigate,
        saveScrollPosition: saveScrollPosition
    };

    var initialState = Object.assign({}, window.history.state || {});
    if (typeof initialState.galScrollY !== 'number') {
        initialState.galScrollY = 0;
        try {
            window.history.replaceState(initialState, '', window.location.href);
        } catch (error) {
            // 忽略受限环境。
        }
    }
})();
