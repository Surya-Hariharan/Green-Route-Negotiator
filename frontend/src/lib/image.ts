const AVATAR_PX = 256;

/** Avatars travel with every profile request, so they are cropped and shrunk before upload. */
export async function shrinkImage(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: AVATAR_PX, height: AVATAR_PX });
  canvas
    .getContext('2d')!
    .drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, AVATAR_PX, AVATAR_PX);
  return canvas.toDataURL('image/jpeg', 0.85);
}
