function arWebPhotoHasResolution(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && Math.min(width, height) >= 720;
}

if (typeof module !== 'undefined' && module.exports) module.exports = arWebPhotoHasResolution;
