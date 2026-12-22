define(['backbone'], function (BB) {
    return BB.View.extend({
        tagName: 'iframe',
        loaded: false,
        events: {
            'load': 'handleLoad'
        },
        initialize: function () {
            this.ready = new Promise((resolve) => this.once('load', resolve));
            this.el.setAttribute('src', 'rss_content.html');
            this.el.setAttribute('name', 'sandbox');
            this.el.setAttribute('scrolling', 'no');
            this.el.setAttribute('tabindex', -1);
        },
        render: function () {
            return this;
        },
        resize: function () {
            this.el.style.height = Math.ceil(this.el.contentDocument.body.getBoundingClientRect().height) + 'px';
        },
        handleLoad: function () {
            this.loaded = true;
            const frameDocument = this.el.contentDocument;
            frameDocument.addEventListener('keydown', app.handleKeyDown);
            frameDocument.querySelector('[data-custom-style]').textContent = bg.settings.get('userStyle');
            frameDocument.addEventListener('click', app.content.content.handleContentClick);
            window.theme.apply(frameDocument);
            // the whole article is visible, only the parent element is scrolled
            new ResizeObserver(() => this.resize()).observe(frameDocument.body);
            this.trigger('load');
        }
    });
});
