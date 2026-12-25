// The Glow light and the rings, drawn in light (design board 5, light.js; Glow is the picked one).

const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const NOISE = `precision highp float;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
`;

export const GLOW = `${NOISE}uniform vec2 R,L;uniform float T,F,B;uniform vec3 CC,DD,FC;
void main(){float h=R.y/R.x;vec2 p=gl_FragCoord.xy/R.x;p.y=h-p.y;
 float mist=.45+1.05*fbm(p*2.4+vec2(T*.05,-T*.07));vec2 q=p-L;
 vec3 c=vec3(.022,.036,.056)+CC*B*mist*(.46/(1.+dot(q,q)*6.5));vec2 r=p-vec2(1.05,h*.86);c+=DD*mist*(.30/(1.+dot(r,r)*5.));
 float y0=dot(c,vec3(.2126,.7152,.0722)),cap=.115;if(y0>.17)c*=(.17+cap*(1.-exp(-(y0-.17)/cap)))/y0;
 if(F>0.){float d=length(p-L);float k=1.-F;c+=FC*(exp(-abs(d-F*1.9)*13.)*k*.95+k*k*k*.42/(1.+d*d*4.));}
 c+=(h1(gl_FragCoord.xy+fract(T))-.5)/170.;gl_FragColor=vec4(c,1.);}`;

/** First light, behind You: stars at the top, the sun low on the water. `Y` is how far the page has scrolled, in widths. */
export const DAWN_SKY = `${NOISE}uniform vec2 R,L;uniform float T,F,B,Y;uniform vec3 CC,DD,FC;
void main(){float h=R.y/R.x;vec2 p=gl_FragCoord.xy/R.x;p.y=h-p.y;float y=p.y/h,Yy=Y*.16;
 float hz=.90+Yy*.30;float up=hz-y;
 vec3 c=mix(vec3(.008,.018,.055),vec3(.03,.075,.15),exp(-max(up,0.)*2.2));float sun=length(vec2(p.x-.5,(y-hz)*h*.55));
 c+=vec3(1.,.62,.30)*exp(-abs(up)*8.)*exp(-pow(p.x-.5,2.)*1.6)*.85*B+CC*exp(-abs(up-.16)*4.6)*.62+vec3(1.,.84,.6)*exp(-sun*6.)*.7;
 for(int i=0;i<3;i++){float f=float(i);float cl=fbm(vec2(p.x*(1.5+f*.7)+T*(.05+.03*f)+f*5.,(y+Yy*.4)*h*(5.-f)+f*3.));float band=smoothstep(.50,.78,cl)*exp(-pow((up-.13-.17*f)*4.2,2.));
  c+=mix(vec3(1.,.70,.46),CC,clamp(up*3.2,0.,1.))*band*(.42-.08*f);}
 float sea=smoothstep(0.,.012,-up);c=mix(c,vec3(.010,.040,.075)+vec3(1.,.66,.36)*exp(up*9.)*exp(-pow((p.x-.5)*(1.6+ns(vec2(p.x*3.,y*90.+T*.6))*2.),2.))*(.25+.75*ns(vec2(p.x*7.,y*130.-T*.9)))*.5,sea);
 for(int i=0;i<2;i++){float f=float(i);float sc=46.+f*34.;vec2 u=vec2(p.x,p.y+Y*(.05+.05*f))*sc+f*31.;vec2 id=floor(u);float r1=h1(id+f),s=step(.978,r1);vec2 of=vec2(h1(id+1.3),h1(id+2.7))*.6+.2;
  float tw=.55+.45*sin(T*(1.+2.*h1(id+5.))+r1*60.);c+=vec3(.86,.93,1.)*s*tw*smoothstep(.17,.0,length(fract(u)-of))*(.95-.2*f)*smoothstep(.70,.25,y);}
 float y0=dot(c,vec3(.2126,.7152,.0722)),cap=.115;if(y0>.17)c*=(.17+cap*(1.-exp(-(y0-.17)/cap)))/y0;
 if(F>0.){float d=length(p-L);float k=1.-F;c+=FC*(exp(-abs(d-F*1.9)*13.)*k*.95+k*k*k*.42/(1.+d*d*4.));}
 c+=(h1(gl_FragCoord.xy+fract(T))-.5)/170.;gl_FragColor=vec4(c,1.);}`;

export const RINGS = `${NOISE}uniform vec2 R,L;uniform float T,V[4],W[4],Z[4],A[4];uniform vec3 Q[4];
void main(){vec2 p=(gl_FragCoord.xy/R-.5)*330.;float r=length(p),a9=atan(p.x,p.y)/6.28318+1.;vec3 c=vec3(0.);float al=0.;
 for(int i=0;i<4;i++){if(Z[i]<.01)continue;float ri=W[i],hw=7.4+max(0.,W[i]-100.)*.55,f=V[i],an=fract(a9-A[i]);vec3 q=Q[i]*Z[i];vec3 c0=c;float al0=al;float dr=abs(r-ri),tr=smoothstep(.8,-.8,dr-hw);
  c=mix(c,q*.10,tr*.9);al=max(al,tr*.6);
  if(f>=.004){float ff=min(f,1.),e=ff*6.28318;float s0=A[i]*6.28318;vec2 a0=ri*vec2(sin(s0),cos(s0)),a1=ri*vec2(sin(e+s0),cos(e+s0));
   float d=(ff>.999||an<ff)?dr:min(length(p-a0),length(p-a1));float s=d-hw,co=smoothstep(.8,-.8,s),o=clamp(d/hw,0.,1.),z=sqrt(max(0.,1.-o*o)),done=step(.999,f);
   float run=exp(-pow(fract(an/max(ff,.05)-T*.16-float(i)*.21)-.5,2.)*90.);
   vec3 k=q*(.70+.42*z)+vec3(1.)*pow(z,7.)*.13+run*(q*.35+.12);float g=(exp(-max(s,0.)*.30)*.24+exp(-max(s,0.)*.07)*.13)*(.75+.65*done+.18*sin(T*1.3+float(i)));c+=q*g*(1.-co);float ti=length(p-a1);c+=(q+.4)*exp(-ti*.17)*.42*(1.-done);k+=exp(-ti*.42)*.55*(1.-done);
   c=mix(c,k,co);al=max(al,co);}
  c=mix(c0,c,Z[i]);al=mix(al0,al,Z[i]);}
 float edge=smoothstep(165.,128.,r);gl_FragColor=vec4(c*edge,al*edge);}`;

export type Uniforms = Record<string, number | number[]>;
/** Lengths of the float arrays in RINGS; every other list is a vector. */
const FLOAT_ARRAYS = new Set(['V', 'W', 'Z', 'A']);

/** A full-canvas painter for one fragment shader; null where WebGL is missing or taken away. */
export function painter(cv: HTMLCanvasElement, frag: string, alpha: boolean): ((scale: number, u: Uniforms) => void) | null {
  const gl = cv.getContext('webgl', { alpha, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl || gl.isContextLost()) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, frag]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(shader)); return null; }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  return (scale, u) => {
    const w = Math.round(cv.clientWidth * scale), h = Math.round(cv.clientHeight * scale);
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(gl.getUniformLocation(program, 'R'), w, h);
    for (const [k, v] of Object.entries(u)) {
      const at = gl.getUniformLocation(program, k);
      if (typeof v === 'number') gl.uniform1f(at, v);
      else if (FLOAT_ARRAYS.has(k)) gl.uniform1fv(at, v);
      else if (v.length === 2) gl.uniform2fv(at, v);
      else gl.uniform3fv(at, v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

const rgb = (s: string) => [0, 2, 4].map((i) => parseInt(s.trim().replace('#', '').slice(i, i + 2), 16) / 255);
/** Pastels make grey light, so light is a deeper version of the same colour. */
export function deep(s: string): number[] {
  const c = rgb(s).map((v) => v ** 1.25), m = Math.min(...c) * 0.82, x = Math.max(...c);
  return c.map((v) => ((v - m) / (x - m || 1)) * Math.min(1, x * 1.08));
}
export const flashColour = (s: string) => rgb(s).map((v) => v ** 1.25);
export function ringColour(s: string): number[] {
  const c = rgb(s), m = Math.min(...c) * 0.45;
  return c.map((v) => (v - m) / (1 - m));
}

export const stillWanted = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Runs `draw` every frame while the page is visible. With reduced motion, time stands still and only the eases
 * that follow a change are drawn: `wake(seconds)` asks for those.
 */
export function loop(draw: (time: number, dt: number) => void) {
  let time = 20, prev = 0, awake = 2, id = 0;
  const still = stillWanted();
  const frame = (now: number) => {
    id = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (document.hidden || (still && awake <= 0)) return;
    if (!still) time += dt;
    awake -= dt;
    draw(time, dt);
  };
  id = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(id), wake: (s: number) => { awake = Math.max(awake, s); } };
}

/** A step of the ease from `a` toward `b`. */
export const ease = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i] - x) * k);
