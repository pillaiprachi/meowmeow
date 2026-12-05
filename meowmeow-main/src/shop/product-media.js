import {catalogChapters} from '../pages/catalog-chapters.js';

const chapterPhotos = new Map(catalogChapters.flatMap(({feature, products, photos}) => [
  feature, ...products.map(({photo}) => photo), ...photos
].map(photo => [photo[0].split('/').at(-1).replace('.webp', ''), photo])));

const existingPreviews = new Set(catalogChapters.flatMap(({feature, products}) => [feature[0], ...products.map(({photo}) => photo[0])]));

function image(type, src, width, height, alt) {
  const stem = src.split('/').at(-1).replace('.webp', '');
  const preview = width >= 960
    ? {src: existingPreviews.has(src) ? src.replace('.webp', '-640.webp') : `/product-media/${stem}-640.webp`, width: 640}
    : undefined;
  return {type, src, width, height, alt, thumb: `/product-media/${stem}-160.webp`, preview};
}

function chapter(type, file, description) {
  const [src, width, height, alt] = chapterPhotos.get(file);
  return image(type, src, width, height, description || alt);
}

// In display order. Each chapter photograph is assigned by subject, with the original caption and dimensions reused.
const photography = {
  'l-istante': [
    chapter('detail', 'img-9200'),
    chapter('editorial', 'img-9182')
  ],
  'la-corsa': [
    chapter('detail', 'img-9306'),
    chapter('model', 'img-9298')
  ],
  'il-controllo': [
    chapter('model', 'curva-shoot3741', 'Il Controllo with a tan coat, white shirt and jeans'),
    chapter('detail', 'curva-shoot3803-3')
  ],
  'il-ritmo': [
    chapter('detail', 'curva-shoot0635-2'),
    chapter('model', 'curva-shoot0584')
  ],
  'nadal-orange': [
    chapter('model', 'curva-shoot-part24017', 'Nadal Orange with a blue jacket and white shirt against a pink backdrop'),
    chapter('detail', 'curva-shoot-part24024')
  ],
  'dusty-rose': [
    chapter('detail', 'curva-shoot-part21913'),
    chapter('editorial', 'curva-shoot-part27783')
  ],
  'il-ferro': [
    chapter('model', 'chapter-4-9029-04', 'Il Ferro with a gray blazer and sunglasses against a shutter'),
    chapter('editorial', 'chapter-4-2283-16'),
  ],
  'il-capitano': [
    chapter('model', 'chapter-4-9029-08', 'Il Capitano with a white shirt and dark blazer against a painted shutter'),
    chapter('detail', 'chapter-4-2283-25'),
  ],
};

export function galleryMedia(id, {name, img, imageWidth, imageHeight = 800, alt: productAlt}) {
  const photos = photography[id] || [];
  const alt = productAlt ?? `${name}, full-length isolated silk tie`;
  if (!photos.length) return img ? [{type: 'product', src: img, width: imageWidth, height: imageHeight, alt}] : [];
  return [image('product', img, imageWidth, imageHeight, alt), ...photos];
}
