// One DCT image per PDF page. Keep the encoded JPEG blobs as binary chunks
// and count actual byte offsets into the cross-reference table.
export function pageSize(w: number, h: number, paper: string) {
  if (paper === 'board') return [w * 0.75, h * 0.75]
  const dims = paper === 'letter' ? [612, 792] : [595.28, 841.89]
  return w > h ? dims.reverse() : dims
}

export function makePDF(images: Blob[], width: number, height: number, size: number[]) {
  const [pw, ph] = size
  const ratio = Math.min(pw / width, ph / height)
  const w = width * ratio,
    h = height * ratio
  const offsets: number[] = []
  const chunks: BlobPart[] = []
  let position = 0
  const emit = (data: string | Blob) => {
    chunks.push(data)
    position += typeof data === 'string' ? data.length : data.size
  }
  const begin = (id: number) => {
    offsets[id] = position
    emit(id + ' 0 obj\n')
  }
  emit('%PDF-1.4\n')
  begin(1)
  emit('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  begin(2)
  const refs = images.map((_, n) => 3 + n * 3 + ' 0 R').join(' ')
  emit('<< /Type /Pages /Count ' + images.length + ' /Kids [' + refs + '] >>\nendobj\n')
  images.forEach((image, n) => {
    const p = 3 + n * 3
    begin(p)
    emit(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im ${p + 1} 0 R >> >> /Contents ${p + 2} 0 R >>\nendobj\n`,
    )
    begin(p + 1)
    emit(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`,
    )
    emit(image)
    emit('\nendstream\nendobj\n')
    begin(p + 2)
    const matrix = [w, 0, 0, h, (pw - w) / 2, (ph - h) / 2].map((v) => v.toFixed(4)).join(' ')
    const paint = 'q ' + matrix + ' cm /Im Do Q\n'
    emit('<< /Length ' + paint.length + ' >>\nstream\n' + paint + 'endstream\nendobj\n')
  })
  const start = position
  emit('xref\n0 ' + offsets.length + '\n0000000000 65535 f\r\n')
  offsets.slice(1).forEach((n) => emit(String(n).padStart(10, '0') + ' 00000 n\r\n'))
  emit('trailer\n<< /Root 1 0 R /Size ' + offsets.length + ' >>\nstartxref\n' + start + '\n%%EOF\n')
  return new Blob(chunks, { type: 'application/pdf' })
}
