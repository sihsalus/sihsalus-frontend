import { type ComponentPropsWithoutRef } from 'react';

export function getLoginArtworkUrls() {
  const spaBase = globalThis.getOpenmrsSpaBase();
  return { avif: `${spaBase}login.avif`, png: `${spaBase}login.png` };
}

export function LoginArtwork(pictureProps: Omit<ComponentPropsWithoutRef<'picture'>, 'children'>) {
  const { avif, png } = getLoginArtworkUrls();

  return (
    <picture {...pictureProps}>
      <source srcSet={avif} type="image/avif" />
      <img src={png} alt="" width="1672" height="1254" />
    </picture>
  );
}
