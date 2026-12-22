/**
 * @module App
 * @submodule views/AddFolder
 */
define([
    'views/Dialog', 'modules/Locale', 'text!templates/addFolder.html'
], function (Dialog, Locale, addFolderTemplate) {
    /**
     * Form for adding new folder
     * @class AddFolder
     * @constructor
     * @extends views/Dialog
     */
    return Dialog.extend({
        id: 'add-folder',

        show: function () {
            this.open(Locale.NEW_FOLDER, document.createRange().createContextualFragment(Locale.translateHTML(addFolderTemplate)));
        },

        save: function () {
            bg.folders.create({
                title: this.el.querySelector('[name=title]').value.trim()
            }, {wait: true});
        }
    });
});
