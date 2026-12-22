define(['backbone'], function (BB) {
    return BB.View.extend({
        tagName: 'div',
        className: 'context-menu-item',
        contextMenu: null,
        events: {
            'click': 'handleClick'
        },
        initialize: function () {
            if (this.model.id) {
                this.el.id = this.model.id;
                // only makes sense in the trash, articleList shows it there
                this.el.hidden = this.model.id === 'context-undelete';
            }
        },
        render: function () {
            while (this.el.firstChild) {
                this.el.removeChild(this.el.firstChild);
            }

            const icon = document.createElement('span');
            icon.className = 'context-menu-icon';
            if (this.model.get('icon')) {
                icon.style.setProperty('--icon', `url("/images/icons/${this.model.get('icon')}.svg")`);
            }
            this.el.append(icon, this.model.get('title'));
            return this;
        },
        handleClick: function (e) {
            const action = this.model.get('action');
            if (action && typeof action === 'function') {
                action(e, app.feeds.feedList);
            }
            this.contextMenu.hide();
        }
    });
});