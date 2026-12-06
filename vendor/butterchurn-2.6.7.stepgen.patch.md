# butterchurn 2.6.7 stepgen patch: rad/ang/hue_shader globals

Patched file: `tools/vendor/butterchurn.min.js` (vendored butterchurn 2.6.7,
minified). Upstream source of the same change would go in
`lib/shaders/presetShader...` template literals; here documented against the
two fragment-shader template sites directly.

## Bug

Both generated fragment shaders (warp + comp) declare per-pixel helpers as
locals inside `main()`:

- warp: `float rad = length(uv_orig - 0.5); float ang = atan(uv_orig.x - 0.5, uv_orig.y - 0.5);`
- comp: `float rad = length(uv - 0.5); float ang = atan(uv.x - 0.5, uv.y - 0.5); vec3 hue_shader = vColor.rgb;`

Preset warp/comp code is concatenated at GLOBAL scope before `main()` (the
`.concat(e, ...)` site). MilkDrop presets that use `rad`/`ang`/`hue_shader`
inside helper functions (e.g. `main_shader_sentinel`) fail to link with
`'rad' : undeclared identifier` - ~21% of the converted corpus (largest
single failure class in the random-300 census).

## Change (both template sites)

Hoist the declarations to global scope, keep the assignments at the top of
`main()`:

```glsl
// before
void main(void) {
  vec3 ret;
  float rad = length(uv - 0.5);
  ...

// after
float rad;
float ang;
vec3 hue_shader;   // comp site only
... preset code (global scope) ...

void main(void) {
  vec3 ret;
  rad = length(uv - 0.5);
  ...
```

Semantics are unchanged for code inside `main()`; helpers outside `main()`
now see the fragment's rad/ang/hue_shader, matching original MilkDrop
behavior where per-pixel vars were visible to the whole translation unit.

## Verification (LINK_STATUS, seeded random-300 vs pre-patch census)

- 59 presets flipped fail -> pass; 0 regressions (pass -> fail) in the same
  300-file sample.
- `'rad'/'ang'/'hue_shader' : undeclared identifier` errors remaining: 0.
- 23 of the 82 previously failing files still fail on OTHER classes
  (sampler2D non-uniform, clamp overload) - separate items.
- Render check: `Geometric/Sphere Wild...` (black pre-patch) best-frame
  luminance 0.698 post-patch.
