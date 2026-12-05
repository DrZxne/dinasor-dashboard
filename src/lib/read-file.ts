// Browser only: size and a few small frames of a photo or video, for the format guess and the AI caption.
export async function readFile(file: File): Promise<{ w: number; h: number; frames: string[] }> {
  const url = URL.createObjectURL(file);
  const shot = (el: CanvasImageSource, w: number, h: number) => {
    const k = Math.min(1, 640 / Math.max(w, h)); const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext("2d")!.drawImage(el, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72).split(",")[1];
  };
  const until = <T,>(p: Promise<T>, ms = 8000) => Promise.race([p, new Promise<never>((_, bad) => setTimeout(() => bad(new Error("timeout")), ms))]);
  try {
    if (file.type.startsWith("image/")) {
      const img = new Image(); img.src = url; await until(img.decode());
      return { w: img.naturalWidth, h: img.naturalHeight, frames: [shot(img, img.naturalWidth, img.naturalHeight)] };
    }
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    await until(new Promise((ok, bad) => { v.onloadeddata = ok; v.onerror = bad; }));
    const w = v.videoWidth, h = v.videoHeight, frames: string[] = [];
    for (const f of [0.12, 0.45, 0.8]) {
      v.currentTime = Math.max(0, (Number.isFinite(v.duration) ? v.duration : 1) * f);
      await until(new Promise((ok) => { v.onseeked = ok; }), 5000);
      frames.push(shot(v, w, h));
    }
    return { w, h, frames };
  } catch { return { w: 0, h: 0, frames: [] }; } finally { URL.revokeObjectURL(url); }
}
