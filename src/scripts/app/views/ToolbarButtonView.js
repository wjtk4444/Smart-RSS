define(['backbone'], function (BB) {
    return BB.View.extend({
        tagName: 'div',
        className: 'button',
        initialize: function () {
            const action = app.actions.get(this.model.get('actionName'));
            this.el.style.setProperty('--icon', `url("/images/icons/${action.get('icon')}.svg")`);

            this.el.dataset.action = this.model.get('actionName');
            this.el.title = action.get('title');

            this.el.view = this;
        }
    });
});
