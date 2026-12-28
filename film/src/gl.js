export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(p, i);
    const name = info.name.replace("[0]", "");
    at[name] = { loc: gl.getUniformLocation(p, info.name), type: info.type, array: info.size > 1 };
  }
  let unit = 0;
  return {
    use(values = {}) {
      gl.useProgram(p);
      unit = 0;
      this.set(values);
    },
    set(values) {
      for (const [name, value] of Object.entries(values)) {
        const u = at[name];
        if (!u) continue;
        if (u.type === gl.SAMPLER_2D) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, value);
          gl.uniform1i(u.loc, unit++);
        } else if (u.type === gl.INT) gl.uniform1i(u.loc, value);
        else if (u.type === gl.FLOAT) u.array ? gl.uniform1fv(u.loc, value) : gl.uniform1f(u.loc, value);
        else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, value);
        else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, value);
        else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, value);
        else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.loc, false, value);
      }
    },
  };
}

export function target(gl, w, h, depth = false) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (depth) {
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  return { tex, fbo, w, h };
}

export async function imageTexture(gl, url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const ext = gl.getExtension("EXT_texture_filter_anisotropic");
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 16);
  return tex;
}

const MARK = [
  [0, "M16.3 0H24.8L27.4 48.1L12 66.3L16.3 0Z"],
  [0, "M73.8 0H89.4C88.2 21.5 76.2 38.2 49.6 50C35.2 63.4 27.6 79.4 26.7 100H10.6C11.4 77.2 19.6 60.8 36 50C59.8 34.4 72.1 19.8 73.8 0Z"],
  [1, "M54.5 54.8C64.2 63.6 74.8 77.5 88.9 100H72.1C64.5 84.8 56.6 70.6 46.8 60.4L54.5 54.8Z"],
];

export function markTexture(gl, side = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = 1000;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.scale(10, 10);
  const spots = [];
  for (const [accent, d] of MARK) {
    ctx.clearRect(0, 0, 100, 100);
    ctx.fill(new Path2D(d));
    const { data } = ctx.getImageData(0, 0, 1000, 1000);
    for (let y = 0; y < 1000; y += 2) for (let x = 0; x < 1000; x += 2) if (data[(y * 1000 + x) * 4 + 3] > 128) spots.push([(x - 500) / 1000, (500 - y) / 1000, accent]);
  }
  const out = new Float32Array(side * side * 4);
  let seed = 7;
  const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < side * side; i++) {
    const [x, y, a] = spots[Math.floor(next() * spots.length)];
    out.set([x + (next() - 0.5) * 0.002, y + (next() - 0.5) * 0.002, a, 1], i * 4);
  }
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, side, side, 0, gl.RGBA, gl.FLOAT, out);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return tex;
}

export function numbersTexture(gl) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = "#fff";
  ctx.font = "500 44px Geist";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const words = ["−4.21%", "+2.87%", "1,284.5", "−12.6%", "+0.93%", "38.4×", "−1.08%", "+18.3%", "0.0412", "−7.75%", "+5.64%", "912.40", "−0.36%", "+3.19%", "24.1×", "−22.9%"];
  for (let i = 0; i < 32; i++) ctx.fillText(words[(i * 7) % 16], (i % 4) * 256 + 128, Math.floor(i / 4) * 64 + 34);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return tex;
}
