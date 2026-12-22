/**
 * @module App
 * @submodule views/Dialog
 */
define(['backbone', 'modules/Locale'], function (BB, Locale) {
    /**
     * Form displayed over the page. Views extending it have to implement method save
     * @class Dialog
     * @constructor
     * @extends Backbone.View
     */
    return BB.View.extend({
        tagName: 'dialog',
        className: 'dialog',
        events: {
            'submit': 'handleSubmit',
            'click .dialog-cancel': 'hide',
            'keydown': 'handleKeyDown'
        },

        /**
         * @method open
         * @param title {String}
         * @param content {Node} fields of the form
         */
        open: function (title, content) {
            const form = document.createElement('form');

            const heading = document.createElement('h2');
            heading.textContent = title;

            const fields = document.createElement('div');
            fields.className = 'dialog-fields';
            fields.appendChild(content);

            const buttons = document.createElement('div');
            buttons.className = 'dialog-buttons';
            const cancel = document.createElement('button');
            cancel.type = 'button';
            cancel.className = 'dialog-cancel';
            cancel.textContent = Locale.CANCEL;
            const ok = document.createElement('button');
            ok.type = 'submit';
            ok.textContent = Locale.OK;
            buttons.append(cancel, ok);

            const error = document.createElement('p');
            error.className = 'dialog-error';
            error.setAttribute('role', 'alert');

            form.append(heading, fields, error, buttons);
            this.el.replaceChildren(form);
            if (!this.el.open) {
                this.el.showModal();
            }
            fields.querySelector('input, select').focus();
        },

        hide: function () {
            this.el.close();
        },

        /**
         * Called before the dialog gets closed, override to correct or reject the entered values
         * @method prepare
         * @return {Promise} message explaining why values can't be saved, dialog stays open then
         */
        prepare: async function () {
            return '';
        },

        handleSubmit: async function (event) {
            event.preventDefault();
            const form = event.target;
            const submit = form.querySelector('[type=submit]');
            const error = form.querySelector('.dialog-error');
            if (submit.disabled) {
                return;
            }
            submit.disabled = true;
            error.textContent = '';
            const message = await this.prepare();
            submit.disabled = false;
            // might have been cancelled or opened again in the meantime
            if (!this.el.open || !form.isConnected) {
                return;
            }
            if (message) {
                error.textContent = message;
                return;
            }
            // closing gives focus back to the page, has to be done before anything else gets selected
            this.hide();
            this.save();
        },

        handleKeyDown: function (event) {
            // otherwise app would handle keys as its shortcuts
            event.stopPropagation();
        }
    });
});
