/**
 * Returns date and time formatted according to settings
 * @module App
 * @submodule helpers/formatDateTime
 * @param date {Number|Date}
 * @param withSeconds {Boolean} ignored for 12 hour clock
 */
define(['helpers/formatDate'], function (formatDate) {
    const DATE_FORMATS = {normal: 'DD.MM.YYYY', iso: 'YYYY-MM-DD', us: 'MM/DD/YYYY'};

    return function (date, withSeconds) {
        const dateFormat = DATE_FORMATS[bg.settings.get('dateType')] || DATE_FORMATS.normal;
        const timeFormat = bg.settings.get('hoursFormat') === '12h' ? 'H:mm a' : (withSeconds ? 'hh:mm:ss' : 'hh:mm');
        return formatDate(new Date(date), dateFormat + ' ' + timeFormat);
    };
});
