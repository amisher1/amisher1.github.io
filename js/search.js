(function () {
    'use strict';

    var searchSequence = 0;

    function initSearch() {
        var app = document.getElementById('search-app');
        if (!app || app.getAttribute('data-search-ready') === 'true') return;
        app.setAttribute('data-search-ready', 'true');

        var currentSequence = ++searchSequence;
        var root = app.getAttribute('data-root') || '/';
        var contentUrl = app.getAttribute('data-content-url') || '/content.json';
        var searchPageUrl = app.getAttribute('data-search-page-url') || '/search/index.html';
        var siteUrl = app.getAttribute('data-site-url') || window.location.origin;
        var pageSize = Number(app.getAttribute('data-page-size')) || 10;
        var params = new URLSearchParams(window.location.search);
        var keyword = (params.get('s') || '').trim();
        var requestedPage = parseInt(params.get('page') || '1', 10) || 1;

        var input = app.querySelector('#search-page-input');
        var titleElement = app.querySelector('#search-title');
        var statusElement = app.querySelector('#search-status');
        var resultList = app.querySelector('#article-list');
        var paginationWrap = app.querySelector('#gal-pagination');
        var paginationList = paginationWrap.querySelector('ul');

        if (input) input.value = keyword;

        function createElement(tagName, className, text) {
            var element = document.createElement(tagName);
            if (className) element.className = className;
            if (typeof text !== 'undefined') element.textContent = text;
            return element;
        }

        function normalize(text) {
            return String(text || '').toLocaleLowerCase();
        }

        function decodeHtml(text) {
            var parser = new DOMParser();
            var documentNode = parser.parseFromString(String(text || ''), 'text/html');
            return (documentNode.body.textContent || '').replace(/\s+/g, ' ').trim();
        }

        function truncate(text, maxLength) {
            if (text.length <= maxLength) return text;
            return text.slice(0, maxLength).replace(/\s+\S*$/, '') + '...';
        }

        function articleUrl(path) {
            var normalizedRoot = root.endsWith('/') ? root : root + '/';
            return normalizedRoot + String(path || '').replace(/^\/+/, '');
        }

        function normalizeInternalLink(rawUrl, fallbackPath) {
            try {
                var parsed = new URL(rawUrl || fallbackPath, window.location.href);
                var siteOrigin = new URL(siteUrl, window.location.href).origin;
                if (parsed.origin === window.location.origin || parsed.origin === siteOrigin) {
                    return parsed.pathname + parsed.search + parsed.hash;
                }
                return parsed.href;
            } catch (error) {
                return fallbackPath;
            }
        }

        function searchUrl(pageNumber) {
            var query = new URLSearchParams();
            query.set('s', keyword);
            if (pageNumber > 1) query.set('page', String(pageNumber));
            return searchPageUrl + '?' + query.toString();
        }

        function articleText(article) {
            var tags = (article.tags || []).map(function (tag) {
                return tag.name || '';
            });
            return normalize([
                article.title || '',
                decodeHtml(article.text || ''),
                decodeHtml(article.excerpt || ''),
                tags.join(' ')
            ].join(' '));
        }

        function getMatchedArticles(content) {
            if (!keyword) return [];
            var query = normalize(keyword);
            var posts = (content.posts || []).filter(function (article) {
                return articleText(article).indexOf(query) !== -1;
            });
            var pages = (content.pages || []).filter(function (page) {
                if (page.path === 'search/index.html' || page.path === '404.html') return false;
                return articleText(page).indexOf(query) !== -1;
            });
            return posts.concat(pages);
        }

        function renderEmptyState(title, description) {
            var empty = createElement('div', 'search-empty well');
            empty.appendChild(createElement('i', 'fa fa-search'));
            empty.appendChild(createElement('h2', '', title));
            empty.appendChild(createElement('p', '', description));
            resultList.appendChild(empty);
        }

        function createResultCard(article) {
            var card = createElement('article', 'well search-result-card');
            var title = createElement('h2', 'search-result-title');
            var link = createElement('a', '', article.title || '未命名页面');
            link.href = articleUrl(article.path);
            title.appendChild(link);
            card.appendChild(title);

            var meta = createElement('div', 'search-result-meta');
            if (article.date) {
                var date = createElement('span', 'search-result-date');
                date.appendChild(createElement('i', 'fa fa-calendar'));
                date.appendChild(document.createTextNode(' ' + article.date));
                meta.appendChild(date);
            }

            (article.tags || []).forEach(function (tag) {
                var tagLink = createElement('a', 'label label-gal', tag.name);
                tagLink.href = normalizeInternalLink(
                    tag.permalink,
                    articleUrl('tags/' + (tag.slug || tag.name || '') + '/')
                );
                meta.appendChild(tagLink);
            });
            if (meta.childNodes.length) card.appendChild(meta);

            var rawSummary = article.excerpt || article.text || '';
            var summaryText = truncate(decodeHtml(rawSummary), 180);
            card.appendChild(createElement(
                'p',
                'search-result-summary',
                summaryText || '这篇文章暂时没有可展示的摘要。'
            ));

            var footer = createElement('div', 'search-result-footer');
            var readMore = createElement('a', 'btn btn-danger', '阅读全文');
            readMore.href = articleUrl(article.path);
            footer.appendChild(readMore);
            card.appendChild(footer);
            return card;
        }

        function renderPagination(currentPage, totalPages) {
            paginationList.innerHTML = '';
            if (totalPages <= 1) {
                paginationWrap.style.display = 'none';
                return;
            }
            paginationWrap.style.display = 'block';

            function addPageItem(label, targetPage, className) {
                var item = createElement('li', className || '');
                var link = createElement('a', '', label);
                link.href = searchUrl(targetPage);
                item.appendChild(link);
                paginationList.appendChild(item);
            }

            if (currentPage > 1) addPageItem('«', currentPage - 1, 'prev');

            var numbers = [];
            if (totalPages <= 7) {
                for (var i = 1; i <= totalPages; i++) numbers.push(i);
            } else {
                var start = Math.max(2, currentPage - 2);
                var end = Math.min(totalPages - 1, currentPage + 2);
                numbers.push(1);
                if (start > 2) numbers.push('left');
                for (var j = start; j <= end; j++) numbers.push(j);
                if (end < totalPages - 1) numbers.push('right');
                numbers.push(totalPages);
            }

            numbers.forEach(function (number) {
                if (number === 'left' || number === 'right') {
                    var ellipsis = createElement('li', 'disabled');
                    ellipsis.appendChild(createElement('span', 'page-numbers dots', '...'));
                    paginationList.appendChild(ellipsis);
                } else if (number === currentPage) {
                    var currentItem = createElement('li', 'current');
                    currentItem.appendChild(createElement('span', 'page-numbers', String(number)));
                    paginationList.appendChild(currentItem);
                } else {
                    addPageItem(String(number), number, '');
                }
            });

            if (currentPage < totalPages) addPageItem('»', currentPage + 1, 'next');
        }

        if (!keyword) {
            titleElement.textContent = '搜索';
            statusElement.textContent = '输入关键词，搜索文章标题、正文和标签。';
            renderEmptyState('开始搜索', '可以试试文章标题、技术关键词或标签名称。');
            return;
        }

        titleElement.textContent = '搜索：' + keyword;
        statusElement.textContent = '正在搜索...';

        window.fetch(contentUrl, { cache: 'no-cache' })
            .then(function (response) {
                if (!response.ok) throw new Error('搜索索引加载失败');
                return response.json();
            })
            .then(function (content) {
                if (currentSequence !== searchSequence || !document.body.contains(app)) return;

                var matches = getMatchedArticles(content);
                var totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
                var currentPage = Math.min(Math.max(1, requestedPage), totalPages);

                resultList.innerHTML = '';
                statusElement.textContent = matches.length
                    ? '找到 ' + matches.length + ' 条与“' + keyword + '”相关的内容。'
                    : '没有找到与“' + keyword + '”相关的内容。';

                if (!matches.length) {
                    renderEmptyState('没有找到结果', '请尝试更短的关键词，或检查输入是否有误。');
                    paginationWrap.style.display = 'none';
                    return;
                }

                var startIndex = (currentPage - 1) * pageSize;
                matches.slice(startIndex, startIndex + pageSize).forEach(function (article) {
                    resultList.appendChild(createResultCard(article));
                });
                renderPagination(currentPage, totalPages);
            })
            .catch(function () {
                if (currentSequence !== searchSequence || !document.body.contains(app)) return;
                resultList.innerHTML = '';
                statusElement.textContent = '搜索暂时不可用。';
                renderEmptyState('加载失败', '搜索索引没有成功加载，请稍后刷新页面重试。');
                paginationWrap.style.display = 'none';
            });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSearch);
    } else {
        initSearch();
    }
    document.addEventListener('gal:page-loaded', initSearch);
})();
