define([
        'views/Dialog', 'modules/Locale', 'text!templates/propertiesView.html', 'text!templates/propertiesDetails.html'
    ],
    function (Dialog, Locale, propertiesTemplate, propertiesDetails) {

        return Dialog.extend({
            id: 'properties',
            current: null,
            heading: Locale.PROPERTIES,

            /**
             * Reads values of the form, except for the password as it has to be encrypted
             * @method getSourceData
             * @return Object
             */
            getSourceData: function () {
                const value = (selector) => this.el.querySelector(selector).value;
                return {
                    title: value('#prop-title').trim(),
                    url: app.fixURL(value('#prop-url').trim()),
                    username: value('#prop-username'),
                    folderID: value('#prop-parent'),
                    updateEvery: parseInt(value('#prop-update-every')),
                    autoremove: parseInt(value('#prop-autoremove')),
                    autoremovesetting: value('#prop-autoremovesetting'),
                    proxyThroughFeedly: this.el.querySelector('#prop-proxy').checked,
                    openEnclosure: value('#openEnclosure'),
                    defaultView: value('#defaultView')
                };
            },
            save: function () {
                const updateEvery = parseInt(this.el.querySelector('#prop-update-every').value);
                const autoRemove = parseInt(this.el.querySelector('#prop-autoremove').value);
                const autoRemoveSetting = this.el.querySelector('#prop-autoremovesetting').value;
                const folderId = this.el.querySelector('#prop-parent').value;

                if (this.current instanceof bg.Source) {
                    /* encrypt the password */
                    this.current.setPass(this.el.querySelector('#prop-password').value);

                    this.current.save(this.getSourceData());
                    if (folderId === '0') {
                        this.current.unset('folderID');
                    }
                } else {
                    let iterator = [];
                    if (this.current instanceof bg.Folder) {
                        iterator = bg.sources.where({folderID: this.current.id});
                        this.current.save({
                            title: this.el.querySelector('#prop-title').value
                        });

                    } else if (Array.isArray(this.current)) {
                        iterator = this.current;
                    }
                    if (updateEvery >= -1) {
                        iterator.forEach(function (source) {
                            source.save({updateEvery: updateEvery});
                        });
                    }
                    if (autoRemove >= -1) {
                        iterator.forEach(function (source) {
                            source.save({autoremove: autoRemove});
                        });
                    }
                    if (autoRemoveSetting !== '-2') {
                        iterator.forEach(function (source) {
                            source.save({autoremovesetting: autoRemoveSetting});
                        });
                    }

                    if (folderId >= 0) {
                        iterator.forEach(function (source) {
                            if (folderId === '0') {
                                source.unset('folderID');
                            } else {
                                source.save({folderID: folderId});
                            }
                        });
                    }
                }
            },
            renderSource: function () {
                /* decrypt password */
                const properties = this.current.toJSON();
                properties.password = this.current.getPass();

                const fragment = document.createRange().createContextualFragment(Locale.translateHTML(propertiesTemplate));

                fragment.querySelector('#property-title-label input').value = properties.title;
                fragment.querySelector('#property-title-address input').value = properties.url;
                const details = document.createRange().createContextualFragment(Locale.translateHTML(propertiesDetails));
                details.querySelector('#prop-username').value = properties.username;
                details.querySelector('#prop-password').value = properties.password;
                details.querySelector('#prop-proxy').value = properties.proxyThroughFeedly;

                fragment.appendChild(details);

                this.open(this.heading, fragment);

                let folders = bg.folders;
                let parentSelect = this.el.querySelector('#prop-parent');
                folders.forEach((folder) => {
                    const option = document.createElement('option');
                    option.textContent = folder.get('title');
                    option.setAttribute('value', folder.get('id'));
                    if (folder.get('id') === this.current.get('folderID')) {
                        option.setAttribute('selected', '');
                    }
                    parentSelect.insertAdjacentElement('beforeend', option);
                });

                this.el.querySelector('#prop-update-every').value = this.current.get('updateEvery');
                this.el.querySelector('#prop-autoremove').value = this.current.get('autoremove');
                this.el.querySelector('#prop-autoremovesetting').value = this.current.get('autoremovesetting');
                this.el.querySelector('#openEnclosure').value = this.current.get('openEnclosure');
                this.el.querySelector('#defaultView').value = this.current.get('defaultView');
                this.el.querySelector('#prop-proxy').checked = !!this.current.get('proxyThroughFeedly');
            },
            renderGroup: function () {
                const isFolder = this.current instanceof bg.Folder;
                const listOfSources = isFolder ? bg.sources.where({folderID: this.current.id}) : this.current;

                // folder may be empty
                const firstSource = listOfSources[0] || new bg.Source();

                const params = {
                    updateEveryDiffers: false,
                    autoremoveDiffers: false,
                    folderIdDiffers: false,
                    firstUpdate: firstSource.get('updateEvery'),
                    firstAutoremove: firstSource.get('autoremove'),
                    firstFolderId: firstSource.get('folderID')
                };


                const properties = isFolder ? Object.assign(params, this.current.attributes) : params;

                /**
                 * Test if all selected feeds has the same properties or if they are mixed
                 */
                if (!isFolder) {
                    params.updateEveryDiffers = listOfSources.some(function (c) {
                        if (params.firstUpdate !== c.get('updateEvery')) {
                            return true;
                        }
                    });

                    params.autoremoveDiffers = listOfSources.some(function (c) {
                        if (params.firstAutoremove !== c.get('autoremove')) {
                            return true;
                        }
                    });

                    params.folderIdDiffers = listOfSources.some(function (c) {
                        if (params.firstFolderId !== c.get('folderID')) {
                            return true;
                        }
                    });
                }

                /**
                 * Create HTML
                 */
                const fragment = document.createRange().createContextualFragment(Locale.translateHTML(propertiesTemplate));

                const labelTitle = fragment.querySelector('#property-title-label');
                if (properties.title) {
                    labelTitle.querySelector('input').value = properties.title;
                } else {
                    fragment.removeChild(labelTitle);
                }
                const labelUrl = fragment.querySelector('#property-title-address');
                if (properties.url) {
                    labelUrl.querySelector('input').value = properties.url;
                } else {
                    fragment.removeChild(labelUrl);
                }


                const folders = bg.folders;
                const parentSelect = fragment.querySelector('#prop-parent');
                folders.forEach((folder) => {
                    const option = document.createElement('option');
                    option.textContent = folder.get('title');
                    option.setAttribute('value', folder.get('id'));
                    parentSelect.insertAdjacentElement('beforeend', option);
                });

                this.open(this.heading, fragment);


                const elementUpdateEvery = this.el.querySelector('#prop-update-every');
                if (properties.updateEveryDiffers) {
                    const option = document.createRange().createContextualFragment(`<option value="-2">&lt;mixed&gt;</option>`);
                    elementUpdateEvery.prepend(option);
                    elementUpdateEvery.value = -2;
                } else {
                    elementUpdateEvery.value = params.firstUpdate;
                }

                const elementParent = this.el.querySelector('#prop-parent');
                if (properties.folderIdDiffers) {
                    const option = document.createRange().createContextualFragment(`<option value="-2">&lt;mixed&gt;</option>`);
                    elementParent.prepend(option);
                    elementParent.value = -2;
                } else {
                    elementParent.value = params.firstFolderId;
                }

                const elementAutoremove = this.el.querySelector('#prop-autoremove');
                if (properties.autoremoveDiffers) {
                    const option = document.createRange().createContextualFragment(`<option value="-2">&lt;mixed&gt;</option>`);
                    elementAutoremove.prepend(option);
                    elementAutoremove.value = -2;
                } else {
                    elementAutoremove.value = params.firstAutoremove;
                }

                const elementAutoremoveSetting = this.el.querySelector('#prop-autoremovesetting');
                const firstAutoremoveSetting = firstSource.get('autoremovesetting');
                if (listOfSources.some((source) => source.get('autoremovesetting') !== firstAutoremoveSetting)) {
                    const option = document.createRange().createContextualFragment(`<option value="-2">&lt;mixed&gt;</option>`);
                    elementAutoremoveSetting.prepend(option);
                    elementAutoremoveSetting.value = -2;
                } else {
                    elementAutoremoveSetting.value = firstAutoremoveSetting;
                }
            },

            show: function (source) {
                this.current = source;
                if (this.current instanceof bg.Source) {
                    this.renderSource();
                } else {
                    this.renderGroup();
                }
            }
        });
    });
