// Kamera bersama (DOM + three.js). Mode terang: kamera = scroll jendela, zoom 1 (perilaku asli, tidak berubah).
// Mode atmosfer: kamera virtual dengan ZOOM — halaman (.page) & lapisan huruf di-transform CSS, jendela tidak menggulir.
// Koordinat dunia = piksel dokumen. layar = zoom * (dunia - kamera).
export const V = { on: false, z: 1, x: 0, y: 0, ax: 0, ay: 0, az: 1 };     // x,y,z = target halus; ax,ay,az = nilai yang SEDANG diterapkan ke DOM
export const camNow = () => V.on ? { x: V.ax, y: V.ay, z: V.az } : { x: window.scrollX, y: window.scrollY, z: 1 };
export const toW = r => { const c = camNow(); return { left: r.left / c.z + c.x, right: r.right / c.z + c.x, top: r.top / c.z + c.y, bottom: r.bottom / c.z + c.y, width: r.width / c.z, height: r.height / c.z }; };
export const rectW = el => toW(el.getBoundingClientRect());
