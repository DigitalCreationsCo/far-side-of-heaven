const params = new URLSearchParams(location.search)

export const isMobile =
  params.get('mobile') === '1' ||
  (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

export const forceNoBC = params.get('nobc') === '1'
