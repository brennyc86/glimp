// Glimp, beelden verkleinen (schermafbeelding in de extensie, gekozen foto in de web-app).
// Grote beelden kosten veel tokens en de diensten schalen ze toch terug; daarom maximaal 1568 pixels aan de lange kant.

export const MAX_BEELD = 1568;

// blob -> { mime, base64, dataUrl }, altijd JPEG.
export async function verkleinBlob(blob, max = MAX_BEELD) {
  const bmp = await laadBeeld(blob);
  const breed = bmp.width || bmp.naturalWidth;
  const hoog = bmp.height || bmp.naturalHeight;
  if (!breed || !hoog) throw new Error('leeg beeld');
  const schaal = Math.min(1, max / Math.max(breed, hoog));
  const w = Math.max(1, Math.round(breed * schaal));
  const h = Math.max(1, Math.round(hoog * schaal));
  let uit;
  if (typeof document !== 'undefined') {
    const doek = document.createElement('canvas');
    doek.width = w;
    doek.height = h;
    const ctx = doek.getContext('2d');
    ctx.fillStyle = '#fff'; // doorzichtige delen (png) wit, niet zwart
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    uit = await new Promise((klaar, mis) => doek.toBlob((b) => (b ? klaar(b) : mis(new Error('toBlob mislukt'))), 'image/jpeg', 0.82));
  } else {
    const doek = new OffscreenCanvas(w, h);
    doek.getContext('2d').drawImage(bmp, 0, 0, w, h);
    uit = await doek.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  }
  bmp.close?.();
  const dataUrl = await new Promise((klaar, mis) => {
    const lezer = new FileReader();
    lezer.onload = () => klaar(String(lezer.result));
    lezer.onerror = () => mis(lezer.error);
    lezer.readAsDataURL(uit);
  });
  return { mime: 'image/jpeg', base64: dataUrl.split(',')[1], dataUrl };
}

export async function verkleinDataUrl(dataUrl, max = MAX_BEELD) {
  return verkleinBlob(await (await fetch(dataUrl)).blob(), max);
}

// createImageBitmap waar het kan; anders (oudere Safari) via een <img>.
async function laadBeeld(blob) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* val terug op <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
