(function ($) {
	'use strict';

	var issueStorageKey = 'gal-issue-dismissed-v1';

	function initIssue(root) {
		var issue = $(root || document).find('#gal-issue');
		if (!issue.length) return;

		try {
			if (window.localStorage.getItem(issueStorageKey) === '1') {
				issue.hide();
			}
		} catch (error) {
			// 浏览器禁用存储时，公告仍可在当前页面关闭。
		}

		issue.find('.close').off('click.galBlog').on('click.galBlog', function () {
			try {
				window.localStorage.setItem(issueStorageKey, '1');
			} catch (error) {
				// 忽略隐私模式或浏览器存储限制。
			}
		});
	}

	function initSearchForm(root) {
		$(root || document).find('#search-form .btn-gal').each(function () {
			$(this).off('click.galBlog').on('click.galBlog', function (event) {
				var searchInput = $(this).prev();
				if (searchInput.val().trim() === '') {
					event.preventDefault();
					searchInput.focus();
				}
			});
		});
	}

	function initPanels(root) {
		var $root = $(root || document);

		$root.find('.panel-toggle').off('click.galBlog').on('click.galBlog', function () {
			var that = $(this);
			var panelGal = that.parents('.panel-gal');
			if (that.hasClass('fa-chevron-circle-up')) {
				that.removeClass('fa-chevron-circle-up').addClass('fa-chevron-circle-down');
				panelGal.addClass('toggled');
			} else {
				that.removeClass('fa-chevron-circle-down').addClass('fa-chevron-circle-up');
				panelGal.removeClass('toggled');
			}
		});

		$root.find('.panel-remove').off('click.galBlog').on('click.galBlog', function () {
			var that = $(this);
			that.parents('.panel').animate({ opacity: 0 }, 300, function () {
				$(this).css('display', 'none');
			});
		});
	}

	function initSidebarTabs(root) {
		var sidebarTabs = $(root || document).find('#tags-tab, #friend-links-tab, #links-tab');
		if (!sidebarTabs.length) return;

		sidebarTabs.first().tab('show');
		sidebarTabs.off('click.galBlog').on('click.galBlog', function (event) {
			event.preventDefault();
			$(this).tab('show');
		});
	}

	function initPage(root) {
		initIssue(root);
		initSearchForm(root);
		initPanels(root);
		initSidebarTabs(root);
	}

	function initBackgroundSlideshow() {
		if (!window.slideConfig) return;

		var slideList = [];
		var prefix = window.slideConfig.prefix;
		var ext = '.' + window.slideConfig.ext;
		var maxCount = Number(window.slideConfig.maxCount);
		if (maxCount > 0) {
			var slideCount = Math.min(6, maxCount);
			while (slideList.length < slideCount) {
				var n = Math.floor(Math.random() * maxCount) + 1;
				if (slideList.indexOf(n) === -1) slideList.push(n);
			}
		}

		$('.cb-slideshow').find('span').each(function (index, span) {
			if (slideList.length) {
				$(span).css('backgroundImage', 'url(\'' + prefix + slideList[index % slideList.length] + ext + '\')');
			}
		});
	}

	function initGoTop() {
		var goTop = $('#gal-gotop');
		if (!goTop.length) return;

		goTop.css('bottom', '-40px').css('display', 'block');
		$(window).on('scroll.galBlog', function () {
			goTop.css('bottom', $(this).scrollTop() > 200 ? '20px' : '-40px');
		});
		goTop.on('click.galBlog', function () {
			$('body,html').animate({ scrollTop: 0 }, 800);
		});
	}

	$(function () {
		initBackgroundSlideshow();
		initGoTop();
		initPage(document);
	});

	document.addEventListener('gal:page-loaded', function (event) {
		initPage(event.detail && event.detail.root ? event.detail.root : document);
	});
})($);
