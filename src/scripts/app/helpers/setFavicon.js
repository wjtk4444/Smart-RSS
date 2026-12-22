/**
 * @module App
 * @submodule helpers/setFavicon
 */
define(function () {
    const DEFAULT_ICON = '/images/feed.png';

    /**
     * Replaces image with generic icon of feed
     */
    function useGenericIcon(image) {
        const icon = document.createElement('span');
        icon.className = image.className + ' mask-icon';
        icon.style.setProperty('--icon', 'url("/images/icons/feed.svg")');
        image.replaceWith(icon);
    }

    /**
     * Displays icon of the feed, or the generic one if feed has no (working) icon
     * @param image {HTMLImageElement} image that is already in the document or fragment
     * @param favicon {String}
     */
    return function (image, favicon) {
        if (!favicon || favicon === DEFAULT_ICON) {
            useGenericIcon(image);
            return;
        }
        image.addEventListener('error', () => useGenericIcon(image), {once: true});
        image.src = favicon;
    };
});
