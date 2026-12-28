/**
 * One frame is the average of many drawings, each from its own moment while the shutter is open. That is motion blur
 * without a filter. Where nothing moves, the average of equal colours is that colour, so flat stays flat.
 */
export class Blur {
  private readonly gl: WebGL2RenderingContext;
  private readonly page: HTMLCanvasElement;
  private readonly draw2d: CanvasRenderingContext2D;
  private readonly texture: WebGLTexture;
  private readonly sum: WebGLTexture;
  private readonly target: WebGLFramebuffer;
  private readonly weight: WebGLUniformLocation | null;

  constructor(canvas: HTMLCanvasElement, private readonly width: number, private readonly height: number) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true });
    if (!gl?.getExtension("EXT_color_buffer_float")) throw new Error("The flat mode needs WebGL 2 with float buffers, and this browser has none");
    this.gl = gl;
    this.page = document.createElement("canvas");
    this.page.width = width;
    this.page.height = height;
    // Not { alpha: false }: on an opaque canvas the browser smooths letters for LCD screens, and gives them coloured edges.
    this.draw2d = this.page.getContext("2d") as CanvasRenderingContext2D;
    const shader = (type: number, source: string) => {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${source}`);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, "out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }"));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, "in vec2 uv; out vec4 color; uniform sampler2D map; uniform float weight; void main() { color = vec4(texture(map, uv).rgb * weight, 1.0); }"));
    gl.linkProgram(program);
    gl.useProgram(program);
    this.weight = gl.getUniformLocation(program, "weight");
    const texture = () => {
      const t = gl.createTexture() as WebGLTexture;
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, key, value);
      return t;
    };
    this.texture = texture();
    this.sum = texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    this.target = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sum, 0);
    gl.viewport(0, 0, width, height);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }

  /** `draw` fills the whole page every time. It gets the moment inside the shutter, 0 to 1. */
  render(count: number, draw: (c: CanvasRenderingContext2D, moment: number) => void) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.uniform1f(this.weight, 1 / count);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    for (let i = 0; i < count; i++) {
      // Each drawing is a fraction of a pixel off, so that edges come out smoother than one drawing can make them.
      this.draw2d.setTransform(1, 0, 0, 1, (((i * 0.618034) % 1) - 0.5) * 0.5, ((i + 0.5) / count - 0.5) * 0.5);
      draw(this.draw2d, (i + 0.5) / count);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.page);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, this.sum);
    gl.uniform1f(this.weight, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
  }

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
