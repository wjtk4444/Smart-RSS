/**
 * Describes how often feeds are updated
 * @module App
 * @submodule helpers/updateInterval
 */
define(['modules/Locale'], function (Locale) {
    const HOUR = 60;
    const DAY = 24 * HOUR;

    return {
        /**
         * Folders don't have their own interval, setting it changes all feeds inside.
         * That's why the most common one is used, in case of a tie the default or the shortest one.
         * Feeds that are never updated count only if there are no others.
         * @param folderID {String}
         * @return {Number|null} interval in minutes, 0 if feeds aren't updated, null if there are no feeds
         */
        ofFolder: function (folderID) {
            const counts = new Map();
            bg.sources.where({folderID: folderID}).forEach((source) => {
                const interval = source.getUpdateInterval();
                counts.set(interval, (counts.get(interval) || 0) + 1);
            });
            if (!counts.size) {
                return null;
            }
            if (counts.size > 1) {
                counts.delete(0);
            }
            const highestCount = Math.max(...counts.values());
            const candidates = [...counts.keys()].filter((interval) => counts.get(interval) === highestCount);
            const defaultInterval = bg.Source.getDefaultUpdateInterval();
            if (candidates.includes(defaultInterval)) {
                return defaultInterval;
            }
            return Math.min(...candidates);
        },

        /**
         * @param source {Source}
         * @return {Boolean} true if interval has to be displayed next to the feed: it's different than the one of the folder
         * (or the default one), or updates of this feed were turned off
         */
        isWorthDisplaying: function (source) {
            if (parseInt(source.get('updateEvery')) === 0) {
                return true;
            }
            const folder = bg.folders.get(source.get('folderID'));
            return source.getUpdateInterval() !== (folder ? this.ofFolder(folder.id) : bg.Source.getDefaultUpdateInterval());
        },

        /**
         * @param minutes {Number}
         * @return {String} e.g. 15m, 1h 30m, 7d
         */
        format: function (minutes) {
            if (!minutes) {
                return Locale.NEVER.toLocaleLowerCase();
            }
            return [[Math.floor(minutes / DAY), 'd'], [Math.floor(minutes % DAY / HOUR), 'h'], [minutes % HOUR, 'm']]
                .filter(([value]) => value)
                .map(([value, unit]) => value + unit)
                .join(' ');
        },

        /**
         * Displays interval in given element
         * @param element {Element}
         * @param minutes {Number|null} null to display nothing
         */
        render: function (element, minutes) {
            element.replaceChildren();
            if (minutes === null) {
                return;
            }
            const icon = document.createElement('span');
            icon.className = 'mask-icon';
            icon.style.setProperty('--icon', `url(/images/icons/${minutes ? 'clock' : 'clock-off'}.svg)`);
            if (minutes) {
                element.append(icon, this.format(minutes));
                return;
            }
            icon.setAttribute('role', 'img');
            icon.setAttribute('aria-label', this.format(minutes));
            element.append(icon);
        }
    };
});
