"use strict";
/* DayAmp visuals: Butterchurn/MilkDrop engine, preset validator (MILK-GUARD),
 * BT.1702-style reduce-flashing output limiter, backdrops, and main LCD/scope.
 */
/* ================= MilkDrop (Butterchurn engine) ================= */
// Presets that ship with Butterchurn 2.4.7 (Base + Extra + Extra2 + MD1) AND appear in projectM Cream of the Crop
const COTC = new Set(["11","444","adameatitfx2martindiscomixlodusgeissludicrousspeedflexiaderrasinhexcollie","adameatitmashupfx2martindiscomixlodusgeissludicrousspeedaderrasi21","adamfx2aderrasiairhandlerlastbreathcalmilusionaldiscontent2","adamfx2geisszylotandflexireactiondiffusion3overloadmix2eatit4bccnj4","aderrasiairhandlerprincipleofsharing","aderrasipotionofspirits","amandiocfeelingwell3","anadamfxnmartininfusion2flexiwhytheskylooksdiffrenttodayadamfxnmartininfusiontacktiledisfunctionb","atributetomartinbombyxmoriftflexiadamfxstahlregenkrashrovastarhdinmilkt","bdrvalshifterfeathersangelwingsphatremix4bdrvetalrmxmixbdrvetal5","beta106ibrilliancespacetimebreakingmash0000its2009andyouhaventreplacedyouranalogtvwithdigital","beta106iburningformseethingmassmash0000firepainteasteregginternals","beta106ipotionofink","copealternativeenergyantimattermod14z","copedigitalsea","copegeissstahlregencartunebendinggelatinemix","copemartinmotherofpearl","copesoarv20","copestrangeattractorflexisletitgrowmixjelly556volumenoisezoomin","copethedraintoheaven","copetheneverendingexplosionofredliquidfire","ech0liquidfiresticksi","eosgeissglowsticksv202reliefmix","eosglowsticksv202geisshpf","eosglowsticksv203music","eosglowsticksv205andprotonlightskrashsbeatcodephatremix02b","eosglowsticksv205andprotonlightskrashsbeatcodephatremix07recursivedemons","eosmultisphere01bphatramix","eosphatcubetracev2","eosphatemergentfactors","eossparkcphatjestermixv2","eoszylotskylightstainedglassmajestymix","evetflexirainboxsplashpoolz","evetrgbsingularity","fedslowfast11","fishbrainflexistitchcraft","fishbrainflexiwitchcraft20","fishbrainflexiwitchcraft20mash0000noonecaresaboutmithenotemajorthird","fishbraingeisswitchcraftgrowmix3","fishbraintheadventuresofprismojenkins","fishbraintoffeecreamandicingsugar","fishbrainwitchcraftnecromancerremixphateditv3","flexibdrvacidetchingjellyv55","flexibouncingballsdoublemindblobneonmix","flexicolorstrike","flexifishbraingeissmartintokamakwitchery","flexigeissandrovastarchaoslayeredtokamak","flexigeissdemonlordunholytokamakclotplot","flexigeisstokamakmindblob20","flexihyperspaceflightbncnjelly4","flexijellyfishmandala","fleximartintunnelofsupraschismatika","fleximindblob20","fleximindblobshinymix","flexinitoramibeatexplorercnbcjelly4","flexipatterntondistrictofmediacapitoloftheunitedabstractionsoffractopia","flexipsychenapping","flexirealitytunnel","flexismashingfractalsacidetchingmix","flexisplattereffects17thewaveagooglelovestorywrittenindecayroam32","flexistahlregengeisstobiaswolfboispacegelatineburstmash0000chromatidalpoolmirrorblasphemy","flexistahlregenjellyshowoffparade","flexistahlregenjellystrike","flexitrulysoftpieceofsoftwarethisisgenerictexturingjelly","flexiwhatisthematrix","geissbrainzoom4","geisscauldronpainterly2saturationremix","geisscauldronpainterlysaturationremix","geisscolorpoxacidimpressionmixcolorsaturationremix","geissdesertrose2","geisseggs","geissexperimentalwavefronts","geissgameoflife3","geissreactiondiffusion2","geissskindots9","geissspiralartifact","geisstwopointedpulsagonmash0000bubonicsuperfluidcentrifuge","goodyegodecontructor","goodymartincrystalpalaceschizotoxinthewildirisbloom16iterations","goodythewildvort","greatwholasershow","hexcolliecelldivision","highaltitudebasketunravelingsinghgroovesnitrogenargonnz","idiotmarphetssurrealdreamhypnoticspiralmix","illusionrovastardottymadspacejelly","luxxxfuckyourcodeii","luxxxgrindface225mgdose","luxxxiwhathappenedrightafteriatethattoxicwastebetaii","luxxxsubtlehiphopflake","martinamandiocadifferentviewofthegreenmachine","martinangelflight","martinanotherkindofgroove","martincastleintheair","martinchainbreaker","martincopelaserdome","martincrystalpalace","martindarkgalaxy","martindiabolo","martindiscomix4","martinelusiveimpressionsmix2flaccmessprophnz2","martinflexidiamondcutterprismaticvortexcomcamilleiwishiwishiwishiwasconstrained","martinfrostycaves2","martinghostcity","martininfinity2010update","martinintothefireworks","martinjourneyintospace","martinludicrousspeed","martinnadamfxinfusionphatyineosmandalachaserftadamfxnmartinthebeastmandalachaserfxh","martinreflectionsonblacktiles","martinshifterarmorialbearingsofrobotopia","martinsomainpink","martinsparkycaleidoscope","martinstahlregenmartinindamash12","martinstahlregenmartinindamash12a","martinstahlregenmartinindamash14","martinstahlregenmartinindamash3","martinstarfieldsectors","martintunnelrace","martinwitchcraftreloaded","mig004version2","mig009","mig014version2","mig028","mig039","mig049","mig079","migcolorful9","migoscilloscope008","milkartistatourbestfedslowfastftadamfxnmartinhdcosmofx","orbfireandfumes2","orbpastelprimer","orbplanetaryalignmentacidburn","orbsandblade","orbsolarradiation","orbtoxicgoo","orbwaaa","phateosbassresponceredmovementsdisorientingnebula3","phatzyloteosspiralmovementsbeatle","phatzyloteossquarefacesv2altcolours","rceordinaryflexifarawaydistancecustombeatdetectionbipolarcolourghostmix","rovastarexplosiveminds","rovastargeisshyperkaleidoscopeglow2motionblurjelly","rovastargeisshyperspacekaleidoscope","rovastarharlequinsfractalencountercancerofsaints","rovastarhyperspace","rovastarloadusgeissfractaldroptriplemix","rovastarloadusgeisstonemappedfractaldrop7c","rovastarloaduszylotfractaldropsparkmachinev20","rovastaroozingresistance","rovastartrippyspermjelly","royalmashup160","royalmashup177","royalmashup197","royalmashup220","royalmashup253","royalmashup326","sawtoothgrinroam","shifterdarktidesbdrvmix","shifterdarktidesbdrvmix2","shifterfractalgrinder","stahlregendotspixelsblockyjellyv2","stahlregengeissrovastarfieldsofflowersmashup9spaceflowerrmxmash0001packeminwegotalonghaulflashlight","stahlregenoldschoolbabyspiralornament","suksmafeignshoulderconcernwhenishouldbeexecutedeverythingiseternallyshrinking","suksmagaeomaentaeclogsmell2steamingwienies2","suksmauninitializedvariabowlhydroponicchronic","suksmavectorexp1couldntnot","variousartists1200774354134mash0000whatthewritersguildisdoingwiththeextramoney","yin190temporalfluctuations","yin191temporalsingularities","yin253artificialpolesofthecontinuumremix3","yin315oceanoflightyoimpeakinyoeosphat","zylotindeaththereislifegeisslayeredmix","zylotindeaththereislifegeisslayeredmixjelly"]);

function mkCustomMilkPreset({ waveR, waveG, waveB, frameEqs, shapes, waves, warp, comp, echoAlpha = 0.4, rot = 0.0 }){
  const defShape = () => ({ baseVals:{ enabled:0, sides:6, additive:1, thickoutline:0, textured:0, num_inst:1, x:0.5, y:0.5, rad:0.12, ang:0, tex_ang:0, tex_zoom:1, r:1, g:1, b:1, a:0.55, r2:1, g2:1, b2:1, a2:0.08, border_r:1, border_g:1, border_b:1, border_a:0.25 }, init_eqs_str:"", frame_eqs_str:"" });
  const defWave = () => ({ baseVals:{ enabled:0, samples:256, sep:0, spectrum:0, usedots:0, scaling:1, smoothing:0.55, r:1, g:1, b:1, a:0.85 }, init_eqs_str:"", frame_eqs_str:"", point_eqs_str:"" });
  return {
    baseVals:{ rating:5, gammaadj:1.7, decay:0.965, echo_zoom:1.01, echo_alpha:echoAlpha, echo_orient:0, wave_mode:0, additivewave:1, wave_dots:0, wave_thick:1, modwavealphabyvolume:1, wave_brighten:1, wrap:1, darken_center:0, darken:0, solarize:0, invert:0, wave_a:1.25, wave_scale:1.15, wave_smoothing:0.75, wave_mystery:-0.15, modwavealphastart:0.75, modwavealphaend:0.95, warpanimspeed:1.2, warpscale:1.4, zoomexp:1.0, fshader:0, zoom:1.014, rot, cx:0.5, cy:0.5, dx:0.0, dy:0.0, warp:0.12, sx:1.0, sy:1.0, wave_r:waveR, wave_g:waveG, wave_b:waveB, wave_x:0.5, wave_y:0.5, ob_size:0.008, ob_r:0, ob_g:0, ob_b:0, ob_a:0, ib_size:0.008, ib_r:0.2, ib_g:0.2, ib_b:0.2, ib_a:0, mv_x:12, mv_y:9, mv_dx:0, mv_dy:0, mv_l:0.5, mv_r:1, mv_g:1, mv_b:1, mv_a:0, b1n:0, b2n:0, b3n:0, b1x:1, b2x:1, b3x:1, b1ed:0.25 },
    init_eqs_str:"",
    frame_eqs_str:frameEqs,
    pixel_eqs_str:"",
    shapes:[0, 1, 2, 3].map(i => Object.assign(defShape(), shapes[i] || {}, { baseVals:Object.assign(defShape().baseVals, shapes[i]?.baseVals || {}) })),
    waves:[0, 1, 2, 3].map(i => Object.assign(defWave(), waves[i] || {}, { baseVals:Object.assign(defWave().baseVals, waves[i]?.baseVals || {}) })),
    warp,
    comp
  };
}

const DAYAMP_CUSTOM_PRESETS = {
  "DayAmp - Rainbow Pride Prism": mkCustomMilkPreset({
    waveR:0.95, waveG:0.85, waveB:0.35,
    frameEqs:"a['rot']=0.014*Math.sin(a['time']*0.55);a['zoom']=1.012+0.025*a['bass_att'];a['wave_r']=0.55+0.45*Math.sin(a['time']*1.8);a['wave_g']=0.55+0.45*Math.sin(a['time']*1.8+2.094);a['wave_b']=0.55+0.45*Math.sin(a['time']*1.8+4.188);a['q1']=a['bass_att'];",
    shapes:[
      { baseVals:{ enabled:1, sides:6, num_inst:2, rad:0.14, r:0.95, g:0.08, b:0.16, a:0.55, r2:1, g2:0.55, b2:0 }, frame_eqs_str:"a['x']=0.5+0.24*Math.cos(a['time']*0.9+a['instance']*3.14);a['y']=0.5+0.22*Math.sin(a['time']*1.1+a['instance']*3.14);a['rad']=0.11+0.05*a['bass_att'];" },
      { baseVals:{ enabled:1, sides:8, num_inst:2, rad:0.12, r:1, g:0.88, b:0.05, a:0.5, r2:0.05, g2:0.78, b2:0.35 }, frame_eqs_str:"a['x']=0.5-0.24*Math.sin(a['time']*0.8+a['instance']*3.14);a['y']=0.5+0.24*Math.cos(a['time']*0.95+a['instance']*3.14);a['ang']=a['time']*1.5;" },
      { baseVals:{ enabled:1, sides:12, rad:0.13, r:0.18, g:0.36, b:0.98, a:0.45, r2:0.58, g2:0.18, b2:0.88 }, frame_eqs_str:"a['rad']=0.12+0.06*a['treb_att'];a['ang']=-a['time']*1.1;" }
    ],
    waves:[
      { baseVals:{ enabled:1, scaling:1.3, r:1, g:0.9, b:0.3, a:0.9 } }
    ],
    warp:"shader_body {\nvec2 uv2 = uv + vec2(sin(uv.y * 8.0 + time * 1.1), cos(uv.x * 8.0 - time * 0.9)) * (0.003 + 0.004 * clamp(bass_att, 0.0, 2.0));\nret = texture2D(sampler_main, uv2).rgb * 0.96;\n}\n",
    comp:"shader_body {\nvec3 fb = texture2D(sampler_main, uv).rgb;\nfloat b = fract(uv.y * 1.2 - time * 0.06 + sin(uv.x * 5.0 + time * 0.9) * 0.05) * 6.0;\nvec3 p1 = vec3(0.89, 0.01, 0.01);\nvec3 p2 = vec3(1.00, 0.55, 0.00);\nvec3 p3 = vec3(1.00, 0.93, 0.00);\nvec3 p4 = vec3(0.00, 0.55, 0.22);\nvec3 p5 = vec3(0.14, 0.28, 0.72);\nvec3 p6 = vec3(0.54, 0.16, 0.62);\nvec3 pride = b < 1.0 ? mix(p1, p2, fract(b)) : b < 2.0 ? mix(p2, p3, fract(b)) : b < 3.0 ? mix(p3, p4, fract(b)) : b < 4.0 ? mix(p4, p5, fract(b)) : b < 5.0 ? mix(p5, p6, fract(b)) : mix(p6, p1, fract(b));\nret = fb * (0.65 + 0.6 * pride) + pride * (0.16 + 0.08 * clamp(bass_att, 0.0, 1.5));\n}\n"
  }),
  "DayAmp - Trans Pride Aurora": mkCustomMilkPreset({
    waveR:0.357, waveG:0.808, waveB:0.980,
    frameEqs:"a['rot']=0.008*Math.sin(a['time']*0.4);a['zoom']=1.010+0.022*a['bass_att'];a['wave_r']=0.65+0.35*Math.sin(a['time']*1.2);a['wave_g']=0.74+0.24*Math.sin(a['time']*1.2+1.2);a['wave_b']=0.92;",
    shapes:[
      { baseVals:{ enabled:1, sides:24, num_inst:2, rad:0.15, r:0.357, g:0.808, b:0.980, a:0.52, r2:1, g2:1, b2:1 }, frame_eqs_str:"a['x']=0.5+0.22*Math.cos(a['time']*0.75+a['instance']*3.14);a['y']=0.5+0.18*Math.sin(a['time']*0.9+a['instance']*3.14);a['rad']=0.13+0.04*a['bass_att'];" },
      { baseVals:{ enabled:1, sides:24, num_inst:2, rad:0.14, r:0.961, g:0.663, b:0.722, a:0.52, r2:1, g2:1, b2:1 }, frame_eqs_str:"a['x']=0.5-0.22*Math.cos(a['time']*0.75+a['instance']*3.14);a['y']=0.5-0.18*Math.sin(a['time']*0.9+a['instance']*3.14);a['rad']=0.12+0.04*a['mid_att'];" },
      { baseVals:{ enabled:1, sides:32, rad:0.11, r:1, g:1, b:1, a:0.38, r2:0.357, g2:0.808, b2:0.980 }, frame_eqs_str:"a['rad']=0.09+0.05*a['treb_att'];" }
    ],
    waves:[
      { baseVals:{ enabled:1, scaling:1.25, r:0.96, g:0.66, b:0.72, a:0.92 } },
      { baseVals:{ enabled:1, scaling:1.1, spectrum:1, r:0.36, g:0.81, b:0.98, a:0.8 } }
    ],
    warp:"shader_body {\nvec2 uv2 = uv + vec2(sin(uv.y * 6.0 + time * 0.85) * 0.004, -0.002 - 0.003 * clamp(bass_att, 0.0, 2.0));\nret = texture2D(sampler_main, uv2).rgb * 0.968;\n}\n",
    comp:"shader_body {\nvec3 fb = texture2D(sampler_main, uv).rgb;\nfloat p = clamp(uv.y * 0.85 + 0.08 + sin(uv.x * 4.5 + time * 0.75) * 0.08, 0.0, 1.0);\nvec3 tBlue = vec3(0.357, 0.808, 0.980);\nvec3 tPink = vec3(0.961, 0.663, 0.722);\nvec3 tWhite = vec3(1.000, 1.000, 1.000);\nvec3 trCol = p < 0.2 ? tBlue : p < 0.4 ? mix(tBlue, tPink, (p - 0.2) * 5.0) : p < 0.6 ? mix(tPink, tWhite, (p - 0.4) * 5.0) : p < 0.8 ? mix(tWhite, tPink, (p - 0.6) * 5.0) : mix(tPink, tBlue, (p - 0.8) * 5.0);\nret = fb * (0.62 + 0.65 * trCol) + trCol * (0.18 + 0.09 * clamp(bass_att, 0.0, 1.5));\n}\n"
  }),
  "DayAmp - Golden Glow Ki": mkCustomMilkPreset({
    waveR:1.0, waveG:0.84, waveB:0.25,
    frameEqs:"a['rot']=0.018*Math.sin(a['time']*0.9);a['zoom']=1.02+0.03*a['bass_att'];a['wave_r']=1.0;a['wave_g']=0.82+0.15*Math.sin(a['time']*2.0);a['wave_b']=0.2+0.15*a['bass_att'];",
    shapes:[
      { baseVals:{ enabled:1, sides:5, num_inst:2, rad:0.16, r:1, g:0.84, b:0.18, a:0.55, r2:1, g2:0.5, b2:0 }, frame_eqs_str:"a['ang']=a['time']*1.8+a['instance']*1.57;a['rad']=0.14+0.06*a['bass_att'];" }
    ],
    waves:[
      { baseVals:{ enabled:1, scaling:1.35, r:1, g:0.86, b:0.32, a:0.95 } }
    ],
    warp:"shader_body {\nvec2 d = uv - 0.5;\nvec2 uv2 = 0.5 + d * (0.985 - 0.008 * clamp(bass_att, 0.0, 2.0));\nret = texture2D(sampler_main, uv2).rgb * 0.96;\n}\n",
    comp:"shader_body {\nvec3 fb = texture2D(sampler_main, uv).rgb;\nfloat aura = exp(-length(uv - 0.5) * 4.2) * (0.35 + 0.25 * clamp(bass_att, 0.0, 1.5));\nvec3 ki = vec3(1.0, 0.82, 0.25);\nret = fb * vec3(1.08, 0.96, 0.52) + ki * aura;\n}\n"
  })
};

const THEME_PRESETS = {
  pride:"DayAmp - Rainbow Pride Prism",
  trans:"DayAmp - Trans Pride Aurora"
};
const normName = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const VIZ_GL_OPTS = { alpha:false, antialias:false, depth:false, stencil:false, premultipliedAlpha:false };
let viz = null, vizGl = null, viz2d = false, viz2dAt = 0, vizReinitAt = 0, presets = {}, presetNames = [], pIdx = 0, wall = false, lastSwitch = 0;
let vizMode = LS.get("ra_vmode") || "dna"; if(!LS.get("ra_vmode2")){ if(vizMode === "hold") vizMode = "dna"; LS.set("ra_vmode", vizMode); LS.set("ra_vmode2", 1); }   /* next/RND used to switch DNA to HOLD for good */
const loadScript = (src, integrity, timeoutMs = 15000) => new Promise((res, rej) => {
  const s = document.createElement("script");
  let settled = false;
  const done = (ok, err) => {
    if(settled) return;
    settled = true;
    clearTimeout(tid);
    if(!ok) s.remove?.();
    ok ? res() : rej(err || new Error("Couldn't load " + src.split("/").pop().split("?")[0]));
  };
  const tid = setTimeout(() => done(false, new Error("Timeout loading " + src.split("/").pop().split("?")[0])), timeoutMs);
  s.src = src;
  if(integrity){ s.integrity = integrity; s.crossOrigin = "anonymous"; }
  s.onload = () => done(true);
  s.onerror = () => done(false);
  document.head.appendChild(s);
});
async function loadScriptRetry(localSrc, cdnSrc, sri, globalName){
  if(globalName && window[globalName]) return true;
  try{ await loadScript(localSrc); return true; }catch{}
  await new Promise(r => setTimeout(r, 450));
  if(globalName && window[globalName]) return true;
  try{ await loadScript(localSrc + (localSrc.includes("?") ? "&" : "?") + "r=" + Date.now()); return true; }catch{}
  if(cdnSrc){ try{ await loadScript(cdnSrc, sri); return true; }catch{} }
  return !!(globalName && window[globalName]);
}
const vizMsg = m => { const el = $("#vizmsg"); if(!el) return; el.textContent = ""; String(m).split("<br>").forEach((t, i) => { if(i) el.appendChild(document.createElement("br")); el.appendChild(document.createTextNode(t)); }); el.style.display = m ? "flex" : "none"; };
function vizMergePresets(all){
  let added = 0;
  const hasCotc = Object.keys(presets).some(k => !Object.hasOwn(DAYAMP_CUSTOM_PRESETS, k) && !libSrc.has(k));
  const filtered = {};
  for(const k in all) if(COTC.has(normName(k))) filtered[k] = all[k];
  const src = Object.keys(filtered).length || hasCotc ? filtered : all;
  for(const k in src) if(!Object.hasOwn(presets, k)){ presets[k] = src[k]; added++; }
  for(const [k, p] of Object.entries(DAYAMP_CUSTOM_PRESETS)){
    if(!Object.hasOwn(presets, k) && typeof milkPresetBad === "function" && milkPresetBad(p) === null){ presets[k] = p; added++; }
  }
  if(added || !presetNames.length){
    const curName = presetNames[pIdx];
    presetNames = Object.keys(presets).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    if(curName){ const ni = presetNames.indexOf(curName); if(ni >= 0) pIdx = ni; }
  }
  return added;
}
/* Critical MilkDrop startup loads butterchurn + base pack + built-in custom presets; Extra packs + library stream in non-blocking after init. */
function vizAssets(){ return vizAssets.p ??= (async () => {
    const ok = await loadScriptRetry("/vendor/butterchurn.min.js", CDN + "butterchurn@2.6.7/lib/butterchurn.min.js", "sha384-UFJaCfaF0GgY3A7CbM6QI84I2k70zdNFGZbjyG5u/0O45ZQ5anDTzZNNWlCMSJq5", "butterchurn");
    if(!ok && !(window.butterchurn?.default || window.butterchurn)) throw new Error("Couldn't load butterchurn engine");
    await loadScriptRetry("/vendor/butterchurnPresets.min.js", CDN + "butterchurn-presets@2.4.7/lib/butterchurnPresets.min.js", "sha384-uq6Hlgqutu/LNpq0SfYtLrftx2ck92d4pFaTwYfCNqQiPZHaqi9aZRQU+u+80/k9", "butterchurnPresets");
    const get = m => { m = m?.default || m; return m?.getPresets ? m.getPresets() : {}; };
    vizMergePresets({ ...get(window.butterchurnPresets) });
    if(!presetNames.length) vizMergePresets(DAYAMP_CUSTOM_PRESETS);
  })().catch(e => { vizAssets.p = null; throw e; }); }
function vizLoadMorePacks(){
  if(vizLoadMorePacks.p) return vizLoadMorePacks.p;
  const packs = [
    ["butterchurnPresetsExtra.min.js", "sha384-I4aIHiYk8f33YX8MUr8IkKZNAgmL2nBL9Rs5Fc2d71ZCp1frX46Vx94HPhFqaRib", "butterchurnPresetsExtra"],
    ["butterchurnPresetsExtra2.min.js", "sha384-n5lEGqvgZrGXgTtAfYc6VK+RSVRzUItciPDp0/wL+pVCaV+XhNfn/ms1DaY6/MWv", "butterchurnPresetsExtra2"],
    ["butterchurnPresetsMD1.min.js", "sha384-p9GrZLGc+qgqnMMEbDQx1LrNPDJA0oNpT1SbM1rXGp/4HyRM4A/HEfIxYQGVrh+c", "butterchurnPresetsMD1"]
  ];
  vizLoadMorePacks.p = (async () => {
    const get = m => { m = m?.default || m; return m?.getPresets ? m.getPresets() : {}; };
    await Promise.all([
      ...packs.map(async ([f, sri, g]) => {
        await loadScriptRetry("/vendor/" + f, CDN + "butterchurn-presets@2.4.7/lib/" + f, sri, g);
        vizMergePresets(get(window[g]));
      }),
      loadLibrary().then(() => {
        const curName = presetNames[pIdx];
        presetNames = Object.keys(presets).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
        if(curName){ const ni = presetNames.indexOf(curName); if(ni >= 0) pIdx = ni; }
      }).catch(() => {})
    ]);
    const pn = $("#pname");
    if(pn && presetNames[pIdx]){ const nm = presetNames[pIdx]; pn.textContent = (pfav.has(nm) ? "★ " : "") + (pIdx + 1) + "/" + presetNames.length + "  " + nm; }
    if(typeof fsHudSync === "function") fsHudSync();
  })().catch(() => { vizLoadMorePacks.p = null; });
  return vizLoadMorePacks.p;
}
function bindMdcEvents(c){
  if(!c || c._bcBound) return;
  c._bcBound = true;
  c.addEventListener("webglcontextlost", e => {
    e.preventDefault();
    viz = null; vizGl = null;
    if(performance.now() - vizReinitAt > 1200) setViz2d(true, "WebGL context lost");
  });
  c.addEventListener("webglcontextrestored", () => {
    viz = null; vizGl = null;
    setTimeout(() => initViz(true), 300);
  });
}
function replaceMdcCanvas(){
  const old = $("#mdc");
  if(!old || !old.parentElement) return old;
  const nc = document.createElement("canvas");
  nc.id = "mdc";
  old.parentElement.replaceChild(nc, old);
  bindMdcEvents(nc);
  return nc;
}
function setViz2d(on, reason){
  viz2d = !!on;
  if(typeof document !== "undefined" && document.body) document.body.classList.toggle("viz2d", viz2d);
  if(viz2d){
    vizMsg("");
    const pn = $("#pname");
    if(pn && !viz && (typeof vizWindowKind !== "function" || vizWindowKind() === "milk")){
      pn.textContent = "2D Reactive Mode" + (reason ? " (" + String(reason).slice(0, 28) + ")" : "");
      pn.title = "Tap ≡ -> Retry MilkDrop WebGL2";
    }
  }
  if(typeof vizSyncBar === "function") vizSyncBar();
  if(typeof fsHudSync === "function") fsHudSync();
}
function renderViz2d(now){
  const dst = $("#mdo");
  if(!dst) return;
  const ref = $("#mdc");
  const w = Math.max(160, Math.min(960, ref?.width || 480)), h = Math.max(90, Math.min(720, ref?.height || 270));
  if(dst.width !== w || dst.height !== h){ dst.width = w; dst.height = h; }
  const g = dst.getContext("2d");
  if(!g) return;
  viz2dAt = now;
  g.fillStyle = "rgba(4,7,18,0.18)";
  g.fillRect(0, 0, w, h);
  const cx = w/2, cy = h/2, minD = Math.min(w, h), t = now*0.0012;
  const hueBase = (t*26 + (pIdx || 0)*47) % 360, pulse = 1 + bass*0.55;
  for(let k = 0; k < 5; k++){
    const r = ((t*0.35 + k/5) % 1)*minD*0.56*pulse + 8;
    const al = Math.max(0.08, 0.72*(1 - r/(minD*0.62)));
    g.strokeStyle = `hsla(${(hueBase + k*48) % 360}, 92%, 62%, ${al.toFixed(2)})`;
    g.lineWidth = Math.max(1.5, minD*0.008*(1 + bass));
    g.beginPath();
    const sides = 6 + (k % 3)*2, rot = t*(k % 2 ? 0.5 : -0.4);
    for(let s = 0; s <= sides; s++){
      const a = rot + s/sides*Math.PI*2, wob = 1 + 0.14*Math.sin(a*3 + t*2.4)*bass;
      const px = cx + Math.cos(a)*r*wob, py = cy + Math.sin(a)*r*wob;
      s ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.stroke();
  }
  if(an && tbuf){
    an.getByteTimeDomainData(tbuf);
    g.strokeStyle = `hsla(${(hueBase + 160) % 360}, 98%, 72%, 0.88)`;
    g.lineWidth = Math.max(2, minD*0.009);
    g.beginPath();
    for(let i = 0; i < 128; i++){
      const x = i/127*w, y = cy + (tbuf[(i*4) % tbuf.length] - 128)/128*h*0.34;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
}
function setPresetByName(name, blend = 2.0){
  if(!name) return false;
  if(!viz){ loPre = name; return false; }
  const idx = presetNames.indexOf(name);
  if(idx < 0) return false;
  setPreset(idx, blend);
  return true;
}
function initViz(forceRetry){
  if(viz && vizGl && !vizGl.isContextLost?.() && !forceRetry) return Promise.resolve();
  if(initViz.p) return initViz.p;
  if(vizGl?.isContextLost?.()){ viz = null; vizGl = null; }
  if(!ac && typeof initAudio === "function"){
    initAudio();
    if(viz && vizGl && !vizGl.isContextLost?.() && !forceRetry) return Promise.resolve();
    if(initViz.p) return initViz.p;
  }
  if(!ac || !vizIn) return Promise.resolve();
  initViz.busy = true;
  vizReinitAt = performance.now();
  if(!viz2d) vizMsg("LOADING MILKDROP…");
  initViz.p = (async () => {
    try{
      await vizAssets();
      const bc = window.butterchurn?.default || window.butterchurn;
      if(!bc || typeof bc.createVisualizer !== "function") throw new Error("MilkDrop engine missing");
      let c = $("#mdc"), gl = c?.getContext?.("webgl2", VIZ_GL_OPTS);
      if(!gl || gl.isContextLost?.()){ c = replaceMdcCanvas(); gl = c?.getContext?.("webgl2", VIZ_GL_OPTS); }
      if(!gl || gl.isContextLost?.()) throw new Error("No WebGL 2 context");
      bindMdcEvents(c);
      try{
        viz = bc.createVisualizer(ac, c, { width:259, height:288, pixelRatio:1, textureRatio:1 });
      }catch(errOnce){
        c = replaceMdcCanvas();
        gl = c?.getContext?.("webgl2", VIZ_GL_OPTS);
        if(!gl || gl.isContextLost?.()) throw errOnce;
        viz = bc.createVisualizer(ac, c, { width:259, height:288, pixelRatio:1, textureRatio:1 });
      }
      vizGl = gl;
      setViz2d(false);
      viz.connectAudio(vizIn); sizeViz();
      if(typeof vizSyncBar === "function") vizSyncBar(); else vizMsg(wall ? "WALLPAPER ACTIVE<br>DOUBLE-CLICK FOR FULLSCREEN" : "");
      const pre = presetNames.indexOf(loPre || (Object.hasOwn(THEME_PRESETS, themeName) ? THEME_PRESETS[themeName] : "")); loPre = "";   /* a loadout's preset, or Pride/Trans paired preset */
      setPreset(pre >= 0 ? pre : S.track && vizMode === "dna" ? dnaPick() : rndPick(), 0);
      vizLoadMorePacks();
    }catch(e){
      console.warn("MilkDrop WebGL2 fallback:", e);
      viz = null; vizGl = null;
      setViz2d(true, e?.message);
      if(presetNames.length) vizLoadMorePacks();
    }
    finally{ initViz.busy = false; initViz.p = null; }
  })();
  return initViz.p;
}
if(typeof document !== "undefined"){
  document.addEventListener("visibilitychange", () => {
    if(typeof photoSyncVideos === "function") photoSyncVideos();
    if(document.hidden) return;
    const shown = vis.viz || wall || fill || stage || document.body.classList.contains("vpstage") || document.body.classList.contains("sngstage") || document.body.classList.contains("pgstage");
    const milkAllowed = !ph.on || (typeof photoMilkActive === "function" && photoMilkActive());
    if(shown && !mgb.on && milkAllowed && !cyber.on && ((!viz && !viz2d) || vizGl?.isContextLost?.())){
      setTimeout(() => initViz(true), 250);
    }
  });
}
/* ---- your own library (serve.py --presets): thousands of converted presets, read one at a time ---- */
const libSrc = new Map(), libBad = new Set(plainArr(LS.get("ra_pflat")).filter(x => typeof x === "string")), libHot = []; let libOff = false, libFails = 0, pTok = 0;
async function loadLibrary(){
  try{ const r = await fetchTimed("api/presets", { credentials:"omit" }, 8000); if(!r.ok) return; const j = await r.json();
    for(const c of Object.keys(j.cats || {})){ if(!Array.isArray(j.cats[c])) continue; for(const n of j.cats[c]){ if(typeof n !== "string") continue; const k = c + " / " + n; if(!Object.hasOwn(presets, k)){ presets[k] = null; libSrc.set(k, [c, n]); } } }
  }catch{}
}
/* Some converted presets draw nothing: one flat colour, black or white. While the player is choosing (DNA, AUTO, FAVS)
   a library preset that has stayed flat for 2.5 s after settling is remembered as broken in this browser and passed over.
   One you picked by hand (HOLD) is never judged. A 16 x 9 look every 400 ms; at most 8 skips in a row. */
const flat = { cv:null, g:null, last:0, since:0, n:0, chain:0 };
function flatWatch(now){
  if(now - flat.last < 400) return; flat.last = now;
  const name = presetNames[pIdx]; if(flat.ok === name || vizMode === "hold" || !libSrc.has(name) || !presets[name] || now - lastSwitch < 3500){ flat.since = 0; flat.n = 0; return; }
  if(!flat.g){ flat.cv = Object.assign(document.createElement("canvas"), { width:16, height:9 }); flat.g = flat.cv.getContext("2d", { willReadFrequently:true }); }
  flat.g.drawImage($("#mdc"), 0, 0, 16, 9); const d = flat.g.getImageData(0, 0, 16, 9).data; let lo = 765, hi = 0;
  for(let i = 0; i < d.length; i += 4){ const v = d[i] + d[i+1] + d[i+2]; if(v < lo) lo = v; if(v > hi) hi = v; }
  if(hi - lo > 24){ flat.since = 0; flat.n = 0; flat.chain = 0; flat.ok = name; return; }   /* it draws: no more readbacks for this preset (each one stalls a frame) */
  flat.since ||= now; if(++flat.n < 5 || now - flat.since < 2500) return;
  flat.since = 0; flat.n = 0; libBad.add(name); LS.set("ra_pflat", [...libBad].slice(-3000)); console.warn("preset draws nothing, skipped:", name);
  if(++flat.chain <= 8) setPreset(rndPick(), 1.5);
}
const libFlight = new Map();
function libFetch(name){ let f = libFlight.get(name); if(!f){ f = libFetch1(name).finally(() => libFlight.delete(name)); libFlight.set(name, f); } return f; }   /* one request per preset, shared by a warm-up and a real pick */
/* Warm-up: after a preset settles, the ones most likely to be asked for next are fetched and checked in the background:
   the neighbours (the arrows), the next random pick (RND, AUTO, FAVS: it is rolled now and used then), and in DNA mode
   the preset of the song that plays next. A pick that is already here switches with no wait. */
let nextRnd = null, warmT = 0;
function libWarm(name){ if(name && libSrc.has(name) && !presets[name] && !libBad.has(name) && !libOff) libFetch(name).catch(() => libBad.add(name)); }
function warmNext(){ clearTimeout(warmT); warmT = setTimeout(() => { if(!viz) return; const n = presetNames.length, pl = pool();
  for(const d of [1, -1]){ let i = pIdx; for(let k = 0; k < n; k++){ i = (i + d + n) % n; if(!pban.has(presetNames[i]) && !libBad.has(presetNames[i])) break; } libWarm(presetNames[i]); }
  if(!nextRnd || !pl.includes(nextRnd) || nextRnd === presetNames[pIdx]) nextRnd = pl[Math.floor(Math.random()*pl.length)]; libWarm(nextRnd);
  if(vizMode === "dna" && S.nextId) libWarm(pl[hash(S.nextId) % pl.length]); }, 600); }
async function libFetch1(name){
  const [c, n] = libSrc.get(name), r = await fetchTimed("presets?" + new URLSearchParams({ c, n }), { credentials:"omit" }, 8000); if(!r.ok) throw new Error("HTTP " + r.status);
  const p = await r.json(), bad = typeof milkPresetBad === "function" ? milkPresetBad(p) : "milk-guard missing"; if(bad) throw new Error("refused: " + bad);   // a preset is code: only the converter's grammar may run
  presets[name] = p; libHot.push(name); if(libHot.length > 40) presets[libHot.shift()] = null; return p;
}

function setPreset(i, blend = 2.7){
  if(!presetNames.length) return;
  const n = presetNames.length; pIdx = ((i % n) + n) % n;
  if(!viz){
    if(viz2d){ lastSwitch = performance.now(); if(typeof fsHudSync === "function") fsHudSync(); }
    return;
  }
  const name = presetNames[pIdx], me = ++pTok;
  const show = wait => {
    const pn = $("#pname"), vf = $("#v_fav");
    const isMilk = typeof vizWindowKind !== "function" || vizWindowKind() === "milk";
    if(pn && isMilk){ pn.textContent = (wait ? "… " : pfav.has(name) ? "★ " : "") + (pIdx+1) + "/" + n + "  " + name; pn.title = name; }
    if(vf && isMilk) vf.classList.toggle("on", pfav.has(name));
    lastSwitch = performance.now();
    if(typeof vizSyncBar === "function") vizSyncBar(wait);
    if(typeof fsHudSync === "function") fsHudSync();
  };
  if(libSrc.has(name) && !presets[name]){ show(true);
    libFetch(name).then(() => { libFails = 0; if(me === pTok) setPreset(i, blend); },
      e => { console.warn("preset", name, e.message); libBad.add(name); if(++libFails >= 5){ libOff = true; flash("Preset library is not answering — using the built-in presets"); } if(me === pTok) setPreset(rndPick(), blend); });
    return; }
  try{ viz.loadPreset(presets[name], blend); }catch(e){ console.warn(e); if(libSrc.has(name)) libBad.add(name); }
  show(false); flat.ok = null; warmNext();
}
const pfav = new Set(plainArr(LS.get("ra_pfav")).filter(x => typeof x === "string")), pban = new Set(plainArr(LS.get("ra_pban")).filter(x => typeof x === "string"));
const pool = () => { let p = presetNames.filter(n => !pban.has(n) && !libBad.has(n) && !(libOff && libSrc.has(n))); if(vizMode === "favs"){ const f = p.filter(n => pfav.has(n)); if(f.length) p = f; } return p.length ? p : presetNames; };
const dnaPick = () => { const p = pool(); return presetNames.indexOf(p[hash(S.track.id || S.track.uri) % p.length]); };
const rndPick = () => { const p = pool(), pre = nextRnd; nextRnd = null; return presetNames.indexOf(pre && p.includes(pre) && pre !== presetNames[pIdx] ? pre : p[Math.floor(Math.random()*p.length)]); };
const dnaApply = () => { if(vizMode === "dna" && S.track && viz) setPreset(dnaPick(), 2.5); };
const stepPreset = d => { if(!viz) return; const n = presetNames.length; let i = pIdx;
  for(let k=0;k<n;k++){ i = (i + d + n) % n; if(!pban.has(presetNames[i])) break; } setPreset(i); };
if($("#v_fav")) $("#v_fav").onclick = () => {
  const k = typeof vizWindowKind === "function" ? vizWindowKind() : "milk";
  if(k === "photo") return typeof photoArrangeSet === "function" && photoArrangeSet(!ph.arrange);
  if(k !== "milk") return;
  const n = presetNames[pIdx]; if(!n) return;
  pfav.has(n) ? pfav.delete(n) : pfav.add(n);
  LS.set("ra_pfav", [...pfav]);
  setPreset(pIdx, 0);
  flashTitle(pfav.has(n) ? "★ PRESET STARRED" : "STAR REMOVED");
};
const banPreset = () => { const n = presetNames[pIdx]; if(!n) return; pban.add(n); pfav.delete(n); LS.set("ra_pban", [...pban]); LS.set("ra_pfav", [...pfav]); flashTitle("PRESET BANNED"); setPreset(rndPick(), 1); };
function setVizMode(m){ vizMode = m; LS.set("ra_vmode", m); const b = $("#v_mode"); if(b && (typeof vizWindowKind !== "function" || vizWindowKind() === "milk")){ b.textContent = m.toUpperCase(); b.classList.toggle("on", m !== "hold"); } if(m === "dna") dnaApply(); if(m === "favs" && viz){ if(![...pfav].length) flash("No starred presets yet — hit ★ on ones you like"); else setPreset(rndPick()); } }
if($("#v_prev")) $("#v_prev").onclick = () => { const k = typeof vizWindowKind === "function" ? vizWindowKind() : "milk"; if(k === "milk") return stepPreset(-1); if(typeof stepBackdrop === "function") stepBackdrop(-1, { source:"vizwindow" }); };
if($("#v_next")) $("#v_next").onclick = () => { const k = typeof vizWindowKind === "function" ? vizWindowKind() : "milk"; if(k === "milk") return stepPreset(1); if(typeof stepBackdrop === "function") stepBackdrop(1, { source:"vizwindow" }); };
/* brightness of MilkDrop only (window, fullscreen and wallpaper): the player windows and the lyrics keep their own */
let vizDim = Math.max(.15, Math.min(1, +LS.get("ra_vdim") || 1));
function setVizDim(v, quiet){ vizDim = Math.max(.15, Math.min(1, Math.round(v*20)/20)); LS.set("ra_vdim", vizDim); document.documentElement.style.setProperty("--mdb", vizDim);
  if(!quiet) flashTitle("MILKDROP " + Math.round(vizDim*100) + "%"); }
setVizDim(vizDim, true);
// reduce-flashing OUTPUT limiter (from the stepgen player, verbatim): caps what
// reaches the eye, not what the analyser feeds the preset. A preset can strobe
// on its own time-based equations regardless of audio, so the input layer was
// the wrong place. Each affected backdrop layer (MilkDrop canvas, bg video)
// composites through a twin canvas: base low pass k=0.22/frame, plus a
// per-frame cap on frame-mean luminance change at ~10% (BT.1702-style large
// flash bound), with a slight desaturation. The mean is read off a 32x18
// probe; the display mean is tracked analytically, no second readback.
// 2026-10-26 correction: flashes are counted on the EXCURSION between local
// extrema of the display mean (a 5-frame climb of 0.5 and back is a real
// flash even when every per-frame step is under the cap), so the limiter
// ALSO bounds the display-mean RANGE over the last ~330 ms (winMs) to kCap:
// no extrema pair more than 10% apart can occur more often than ~3/s.
const outLim = {
  kBase: 0.22, kCap: 0.10, w: 32, h: 18, winMs: 330,
  _st: new WeakMap(),
  step(src, dst) {
    // intrinsic dims: a <video> reports 0 via .width/.height (content attr),
    // which both skipped the resize branch forever and left the twin 0x0
    const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
    if(!sw || !sh) return null;
    let s = this._st.get(src);
    if (!s || dst.width !== sw || dst.height !== sh) {
      dst.width = sw; dst.height = sh;
      s = { g: dst.getContext("2d"),
            p: Object.assign(document.createElement("canvas"), { width: this.w, height: this.h }),
            d: -1, hist: [] };
      s.pg = s.p.getContext("2d", { willReadFrequently: true });
      this._st.set(src, s);
    }
    s.pg.drawImage(src, 0, 0, this.w, this.h);
    const px = s.pg.getImageData(0, 0, this.w, this.h).data;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += (px[i] + px[i + 1] + px[i + 2]) / 765;
    const S = sum / (px.length / 4);
    if (s.d < 0) {   // seed: first shown frame snaps, no fade-in debt
      s.d = S;
      s.hist = [{ t: performance.now(), d: S }];   // the seed is a real displayed frame: the window clamp must account for it
      // the seed must actually be DRAWN: dst is blank here (fresh canvas, or
      // just cleared by the resize above) while s.d claims it shows S. A
      // static source never produces a delta, so without this paint the twin
      // composites black forever (a still clip / slow preset with
      // reduce-flashing on) and a moving source runs darker than intended
      // (tracked mean above the real display, every later blend undershoots)
      s.g.globalAlpha = 1;
      try { s.g.filter = "saturate(0.85)"; } catch (e) {}
      s.g.drawImage(src, 0, 0, dst.width, dst.height);
      return { S, D: s.d, t: 1 };
    }
    // unconstrained next mean: base low pass, per-frame swing capped at kCap
    const delta = Math.abs(S - s.d);
    let target = s.d + Math.min(this.kBase, this.kCap / Math.max(delta, this.kCap)) * (S - s.d);
    // window clamp: keep the display-mean range over the last winMs <= kCap
    const now = performance.now();
    while (s.hist.length && now - s.hist[0].t > this.winMs) s.hist.shift();
    if (s.hist.length) {
      let lo = Infinity, hi = -Infinity;
      for (const h of s.hist) { if (h.d < lo) lo = h.d; if (h.d > hi) hi = h.d; }
      const nLo = Math.min(lo, target), nHi = Math.max(hi, target);
      if (nHi - nLo > this.kCap)   // pull the target inside the running band
        target = Math.max(nLo, Math.min(nHi,
          target > hi ? nLo + this.kCap : nHi - this.kCap));
    }
    // blend alpha that realises the (possibly clamped) target mean; dst holds
    // the previous displayed frame, so its mean is exactly s.d
    let t = delta > 0 ? (target - s.d) / (S - s.d) : 0;
    t = isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
    s.g.globalAlpha = t;
    try { s.g.filter = "saturate(0.85)"; } catch (e) {}
    s.g.drawImage(src, 0, 0, dst.width, dst.height);
    s.g.globalAlpha = 1;
    s.d = target;
    s.hist.push({ t: now, d: target });
    return { S, D: s.d, t };   // exposed for the smoke probe
  },
};
let calm = !!LS.get("ra_calm");
function setCalm(v, quiet){ calm = !!v; LS.set("ra_calm", calm); document.body.classList.toggle("calm", calm); outLim._st = new WeakMap(); if(typeof photoSyncVideos === "function") photoSyncVideos(); if(!quiet) flashTitle(calm ? "REDUCE FLASHING ON" : "REDUCE FLASHING OFF"); }
setCalm(calm, true);
if($("#v_rnd")) $("#v_rnd").onclick = () => {
  const k = typeof vizWindowKind === "function" ? vizWindowKind() : "milk";
  if(k === "photo"){ photoSetShuffle(!ph.shuffle, true); vizSyncBar?.(); return; }
  if(k === "mugen"){
    const cat = typeof backdropMugenCatalog === "function" ? backdropMugenCatalog() : [];
    if(!cat.length) return;
    const cur = cat.findIndex(x => mgb.demoId ? x.demoId === mgb.demoId : x.key === mgb.name);
    const pool = cat.length > 1 ? cat.filter((_, i) => i !== cur) : cat;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if(pick) bgUse("mugen", pick.key);
    return;
  }
  if(k === "cyber"){ if(typeof cyberTrigger === "function") cyberTrigger("pulse"); return; }
  setPreset(rndPick());   /* in DNA mode it lasts for this song; the next song gets its own again */
};
if($("#v_mode")) $("#v_mode").onclick = ev => {
  const k = typeof vizWindowKind === "function" ? vizWindowKind() : "milk";
  if(k === "photo") return showMenu(ev, Object.values(PHOTO_VIBES).map(v => ({ label:v.label, on:() => ph.layout === v.layout && ph.surface === v.surface && ph.frame === v.frame, fn:() => { photoApplyVibe(v.id); vizSyncBar?.(); } })));
  if(k === "mugen") return typeof mugenFightEnter === "function" && mugenFightEnter({ vs:!!mgb.vsIntro });
  if(k === "cyber") return typeof enterTV === "function" && enterTV();
  setVizMode({ dna:"auto", auto:"favs", favs:"hold", hold:"dna" }[vizMode] || "dna");
};
if($("#v_menu")) $("#v_menu").onclick = ev => showMenu(ev, typeof vizMenuItems === "function" ? vizMenuItems() : []);
function sizeViz(){
  const c = $("#mdc"); if(!c) return;
  const host = c.parentElement, fs = document.fullscreenElement === host; let w, h;
  const isTouch = (typeof phone !== "undefined" && phone) || (typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches);
  const dpr = Math.min(isTouch ? 1.5 : 2, devicePixelRatio || 1);
  if(wall || fs || fill || stage || document.body.classList.contains("vpstage") || document.body.classList.contains("sngstage") || document.body.classList.contains("pgstage")){
    w = (fs ? screen.width : innerWidth)*dpr; h = (fs ? screen.height : innerHeight)*dpr;
  }else{
    const r = host.getBoundingClientRect(); w = (r.width || 259*Math.max(1, scale))*dpr; h = (r.height || 288*Math.max(1, scale))*dpr;
  }
  const maxW = isTouch ? 960 : 2560, maxH = isTouch ? 960 : 1600;
  const k = Math.min(1, maxW/Math.max(1, w), maxH/Math.max(1, h)); w = Math.max(160, Math.round(w*k)); h = Math.max(90, Math.round(h*k));
  c.width = w; c.height = h; try{ viz?.setRendererSize(w, h); }catch{}
  if(typeof mgb === "object" && mgb?.on) mgb.at = -1e9;
}
/* ---- cyberspace: the wallpaper for "hack the planet" ----
   Towers on both sides of a street, each a dark box with neon edges and columns of hex scrolling up its faces, seen
   from a camera gliding down the street with a slow sway. Drawn at most 1280 wide, only while it is on screen. */
const HACKERS_PL = "spotify:playlist:5QXI27iYeAGrt7iR8weYAv";   /* public Hackers (1995) OST playlist for hacktheplanet */
const HACKERS_OPENERS = [
  [["Halcyon and On and On", "Orbital", "6l0LbTF2V77M3LPpcOBmqX"], ["HALCYON + ON + ON", "Orbital", "5xcunlfaZvD9BDQsLONI7A"], ["Halcyon and On and On", "Orbital"], ["Halcyon + On + On", "Orbital"]],
  [["Voodoo People", "The Prodigy", "0IYlWIpSsxobpYlFz38VbJ"], ["Voodoo People", "The Prodigy"], ["Voodoo People", "Prodigy"]]
];
const cyber = { on:false, album:null, opener:null, seen:false, wasWall:false, autoFill:false, towers:[], z:0, last:0, evN:0 };
/* what scrolls up a tower: one kind each, read from the top */
const CY_PHRASES = ["HACK THE PLANET", "ZERO COOL", "ACID BURN", "CRASH OVERRIDE", "CEREAL KILLER", "LORD NIKON", "PHANTOM PHREAK", "THE GIBSON",
  "DA VINCI VIRUS", "GARBAGE FILE", "MESS WITH THE BEST", "DIE LIKE THE REST", "POOL ON THE ROOF", "CYBERDELIA", "RISC IS GOOD",
  "2600 HZ", "CCITT NO 5", "1004 HZ TEST", "BLUE BOX", "RED BOX", "SILVER BOX", "GREEN BOX", "6.5536 MHZ", "FINE ARTS 13",
  "GIBSON2SHELL", "26002SHELL", "PAYPHONE2SHELL", "COOKIE2SHELL", "DAYAMP 1998"];
/* DayAmp's own eggs (including the new Bell test lines, operators, international gateways & boxes) scribbled up the towers */
const CY_HINTS = ["KP 141 ST", "KP 131 ST", "KP 101 ST", "KP 181 ST", "KP 1004 ST", "KP 1008 ST", "KP 1002 ST", "KP 105 / 106",
  "2400+2600", "KP2 44 ST", "KP2 81 ST", "KP2 61 ST", "KP2 39 ST", "KP 218 ST", "KP 2111 ST", "KP 90210 ST",
  "1-800-444-4444", "202-762-1401", "1-800-555-TELL", "1-800-CALL-ATT", "555-0011", "555-0199", "6.5536 MHZ",
  "SILVERBOX", "GREENBOX", "REDBOX", "867-5309", "777-FILM", "1-800-CLUB-HSE", "1-900-PSYCHIC", "40 CENTS", "15 CENTS",
  "TUNE 1981", "TUNE 1999", "88MPH", "DIAL 411", "WARGAMES", "BBS", "KEYGEN", "GAMEFAQS"];
/* IRC handles, Hackers (1995) crew, DayAmp credits, and sarcastic 2Shell / 0day culture nods */
const CY_PLAIN = ["@zero_cool", "<acid_burn>", "+crash_ovr", "@the_plague", "#gibson", "ellingson", "@da_vinci", "razor", "blade", "+cereal_k", "<lord_nikon>", "joey_", "/GARBAGE", "WORM.EXE", "#cyberdelia",
  "Gibson2Shell", "Payphone2Shell", "Winamp2Shell", "Cookie2Shell", "CVE-1995-2600", "CVSS 10.0", "0DAY_POC.MP4", "<acidburn_poc>",
  "#2600", "#fine_arts_13", "@bill_acker", "<ward_cbbs>", "+susy_thndr", "<evan_db>", "@geiss", "<webamp>", "<mina>", "@etterna", "+stepmania", "butterchurn", "@nullsoft", "<dayamp>"];
/* how far the code on a tower has scrolled: 2 rows a second at every size, so far towers glide instead of shaking */
const cyScroll = (t, fs) => { const p = t*2, idx = Math.floor(p); return { idx, off:(p - idx)*fs }; };
function cyberRows(rnd){ let last = ""; const pick = a => { let v; do v = a[Math.floor(rnd()*a.length)]; while(v === last); return last = v; }, k = rnd(), rows = [];   /* never the same row twice running */
  if(k < .32){ while(rows.length < 14){ const h = [...pick(CY_PHRASES)].map(c => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")).join("");   /* hex ASCII: decodes to the phrase */
      for(let i = 0; i < h.length; i += 6) rows.push(h.slice(i, i + 6)); rows.push("------"); } }
  else if(k < .72) while(rows.length < 14) rows.push(pick(CY_HINTS));
  else while(rows.length < 14) rows.push(pick(CY_PLAIN));
  return rows.slice(0, 18); }
function cyberTowers(){ const T = []; let seed = 1;
  const rnd = () => (seed = (seed*16807) % 2147483647)/2147483647;
  for(let i = 0; i < 26; i++) for(const side of [-1, 1]){ const lane = 1 + Math.floor(rnd()*3);
    T.push({ x:side*(70 + lane*95 + rnd()*30), z:i*120 + rnd()*60, w:50 + rnd()*40, d:50 + rnd()*50, h:120 + rnd()*420, hue:rnd() < .5 ? 185 : 300, rows:cyberRows(rnd) }); }
  return T; }
function cyberDraw(now){ if(!cyber.on){ chibiDraw(now); return; } requestAnimationFrame(cyberDraw); if(document.hidden) return;
  if(now - (cyber.drawn || 0) < 7.5) return; cyber.drawn = now; chibiDraw(now); if(!(wall || stage)) return;   /* chibi keeps dancing above windows even if wallpaper is toggled */
  const c = $("#cyber"), dpr = Math.min(devicePixelRatio || 1, 2), k = Math.min(1, 1280/(innerWidth*dpr)), W = Math.round(innerWidth*dpr*k), H = Math.round(innerHeight*dpr*k);
  if(c.width !== W || c.height !== H){ c.width = W; c.height = H; }
  const g = c.getContext("2d"), dt = Math.min(.05, (now - (cyber.last || now))/1000); cyber.last = now; cyber.z += dt*(cyber.ev?.k === "overdrive" ? 270 : 90); const t = now/1000;
  const camX = Math.sin(t*.23)*40, camY = 120 + Math.sin(t*.31)*30, f = Math.min(H*.9, W*1.15), cx = W/2 + Math.sin(t*.17)*W*.03, cy = H*.42, L = 26*120;
  const P = (x, y, z) => { const d = Math.max(1, z); return [cx + (x - camX)/d*f, cy - (y - camY)/d*f]; };
  g.fillStyle = "#02030a"; g.fillRect(0, 0, W, H);
  const sky = g.createLinearGradient(0, 0, 0, cy); sky.addColorStop(0, "#04041a"); sky.addColorStop(1, "#1a0630"); g.fillStyle = sky; g.fillRect(0, 0, W, cy);
  cyStars(g, W, cy, t); cyGibson(g, t, P, f);   /* the far things first: the Gibson stands behind the city */
  g.strokeStyle = "rgba(255,40,200,.35)"; g.lineWidth = 1; g.beginPath();   /* the street grid */
  for(let gx = -600; gx <= 600; gx += 60){ const a = P(gx, 0, 20), b = P(gx, 0, 2400); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
  for(let gz = 60 - (cyber.z % 60); gz < 2400; gz += 60){ const a = P(-600, 0, gz), b = P(600, 0, gz); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
  cyPackets(g, dt, P);
  const vis = cyber.towers.map(o => ({ o, z:((o.z - cyber.z) % L + L) % L })).filter(v => v.z > 25 && v.z < 2400).sort((a, b) => b.z - a.z);
  for(const { o, z } of vis){ const x0 = o.x - o.w/2, x1 = o.x + o.w/2, fade = Math.min(1, (2400 - z)/600);
    const q = (pts) => { g.beginPath(); pts.forEach(([x, y, zz], i) => { const [sx, sy] = P(x, y, zz); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.closePath(); };
    const inner = o.x < 0 ? x1 : x0, col = "hsla(" + o.hue + ",100%,60%," + (.85*fade) + ")";
    q([[inner, 0, z], [inner, o.h, z], [inner, o.h, z + o.d], [inner, 0, z + o.d]]); g.fillStyle = "rgba(4,10,24," + (.92*fade) + ")"; g.fill(); g.strokeStyle = col; g.stroke();   /* the side facing the street */
    q([[x0, 0, z], [x0, o.h, z], [x1, o.h, z], [x1, 0, z]]); g.fillStyle = "rgba(6,14,32," + (.95*fade) + ")"; g.fill();
    g.strokeStyle = "hsla(" + o.hue + ",100%,60%," + (.18*fade) + ")"; g.lineWidth = 6; g.stroke(); g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 1;   /* the front, with a glow */
    const [ax, ay] = P(x0, o.h, z), [bx, by] = P(x1, 0, z), fw = bx - ax, fh = by - ay;
    if(fw > 14 && z < 1500){ g.save(); q([[x0, 0, z], [x0, o.h, z], [x1, o.h, z], [x1, 0, z]]); g.clip();   /* code scrolling up the front */
      const fs = Math.max(6, Math.min(15, fw/8.5)), rows = Math.ceil(fh/fs) + 1, { idx, off } = cyScroll(t, fs);   /* rows up to ~11 characters fit */
      g.font = fs + "px monospace"; g.fillStyle = "hsla(" + (o.hue === 185 ? 140 : 185) + ",100%,65%," + (.7*fade) + ")";
      for(let r = 0; r < rows; r++) g.fillText(o.rows[(r + idx) % o.rows.length], ax + 3, ay + r*fs + fs - off);
      g.restore(); } }
  const glow = g.createRadialGradient(cx, cy, 0, cx, cy, W*.5); glow.addColorStop(0, "rgba(120,0,160,.18)"); glow.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  cyEvents(g, W, H, t); }
/* ---- the show ---- */
function cyStars(g, W, cy, t){ const S = cyber.stars ||= Array.from({ length:110 }, (_, i) => [((i*7919) % 997)/997, ((i*104729) % 991)/991, (i % 9)/9]);
  for(const [x, y, k] of S){ const a = .25 + .5*Math.abs(Math.sin(t*(.6 + k) + k*9)); g.fillStyle = "rgba(200,220,255," + a + ")"; g.fillRect(x*W, y*cy*.95, k > .8 ? 2 : 1, k > .8 ? 2 : 1); } }
function cyPackets(g, dt, P){ const Q = cyber.packets ||= [];
  if(Q.length < 26 && Math.random() < .35) Q.push({ x:(Math.floor(Math.random()*21) - 10)*60, z:2300, v:500 + Math.random()*700, h:Math.random() < .5 ? 185 : 300 });
  g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
  for(const p of Q){ p.z -= p.v*dt; if(p.z < 140) continue; const a = P(p.x, 0, p.z), b = P(p.x, 0, p.z + 90); g.strokeStyle = "hsla(" + p.h + ",100%,65%,.75)"; g.lineWidth = Math.min(3, Math.max(1, 2400/p.z*.25));
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  g.restore(); cyber.packets = Q.filter(p => p.z > 140); }
/* events: one at a time; authentic Hackers (1995) scenes + phone-phreak egg nods + meta 2Shell 0day satire */
const CY_EV = { password:8.5, twoshell:9, gibson:12, davinci:8.5, payphone:8.5, garbage:6.5, cookie:7, smiley:6, overdrive:8.5 };
const TWOSHELL_NAMES = ["Gibson2Shell", "Payphone2Shell", "Rollerblade2Shell", "Floppy2Shell", "Cookie2Shell", "Winamp2Shell", "Beep2Shell"];
const TWOSHELL_VECTORS = ["2600 Hz + KP 141 ST -> root@gibson", "2400+2600 Hz + KP2 44 ST -> london", "1700+2200 Hz (6.5536 MHz) -> free call", "1633 Hz AUTOVON A -> preempt trunk", "1-800-444-4444 -> ANAC leak"];
function cyberSfx(kind){
  initAudio();
  if(!ac) return;
  const toneAt = (hz, delay, dur, type = "square", vol = 0.025) => {
    const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(hz, t);
    gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    o.connect(gn); gn.connect(ac.destination); if(synthBus) gn.connect(synthBus);
    o.start(t); o.stop(t + dur + 0.02);
  };
  if(kind === "payphone"){ if(typeof phTone === "function") phTone([2600], 0, 0.28, 0.022); else toneAt(2600, 0, 0.25, "sine"); }
  else if(kind === "cookie"){ [523, 659, 784].forEach((f, i) => toneAt(f, i * .07, .06, "square", .024)); }
  else if(kind === "password"){ [880, 1175, 1760].forEach((f, i) => toneAt(f, i * .06, .08, "triangle", .024)); }
  else if(kind === "davinci" || kind === "smiley"){ toneAt(330, 0, .12, "sawtooth", .022); toneAt(247, .13, .14, "sawtooth", .022); }
  else if(kind === "overdrive"){
    const t = ac.currentTime + 0.01, o = ac.createOscillator(), gn = ac.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(1046, t + 0.45);
    gn.gain.setValueAtTime(0.028, t); gn.gain.exponentialRampToValueAtTime(0.0004, t + 0.48);
    o.connect(gn); gn.connect(ac.destination); if(synthBus) gn.connect(synthBus);
    o.start(t); o.stop(t + 0.5);
  } else { toneAt(660, 0, .09, "square", .02); }
}
function cyberTrigger(kind){
  if(!Object.hasOwn(CY_EV, kind)) return;
  cyber.evN = (cyber.evN || 0) + 1;
  cyber.lastEv = kind;
  cyber.ev = { k:kind, t0:performance.now()/1000, dur:CY_EV[kind], idx:cyber.evN };
  cyberSfx(kind);
  document.querySelectorAll("#htphud button[data-cy]").forEach(b => b.classList.toggle("on", b.dataset.cy === kind));
}
function cyEv(t){ let e = cyber.ev; if(e && t - e.t0 < e.dur) return e;
  if(e && !e.gap){ cyber.ev = { gap:true, t0:t, dur:1.8 + Math.random()*2.5 }; return null; } if(e && e.gap && t - e.t0 < e.dur) return null;
  if(!e && !cyber.evStart){ cyber.evStart = t; return null; } if(!e && t - cyber.evStart < 2.2) return null;
  const n = cyber.evN || 0; cyber.evN = n + 1;
  const ks = Object.keys(CY_EV).filter(k => k !== cyber.lastEv);
  const k = n === 0 ? "password" : n === 1 ? "twoshell" : n === 2 ? "payphone" : ks[Math.floor(Math.random()*ks.length)];
  cyber.lastEv = k;
  return cyber.ev = { k, t0:t, dur:CY_EV[k], idx:n }; }
const ease = x => x < 0 ? 0 : x > 1 ? 1 : x*x*(3 - 2*x);
function cyGibson(g, t, P, f){ const e = cyber.ev; if(!e || e.k !== "gibson") return; const u = Math.max(0, Math.min(1, (t - e.t0)/e.dur)), a = ease(u*4)*ease((1 - u)*4), z = 2300, rise = ease(u*2.5);
  g.save(); g.globalAlpha = a; g.globalCompositeOperation = "lighter"; const H = 640*rise, R = 170;
  const [bx, by] = P(0, 0, z), [, ty] = P(0, H, z), rw = R/z*f*1.05;
  const beam = g.createLinearGradient(0, by, 0, ty); beam.addColorStop(0, "rgba(0,240,255,.35)"); beam.addColorStop(1, "rgba(255,0,200,.05)"); g.fillStyle = beam; g.fillRect(bx - rw, ty, rw*2, by - ty);
  for(let i = 0; i <= 14; i++){ const y = H*i/14, [, sy] = P(0, y, z), w = rw*(1 - i/40), pulse = .5 + .5*Math.sin(t*3 - i*.6);
    g.strokeStyle = "hsla(" + (185 + i*8) + ",100%," + (55 + pulse*25) + "%," + (.5 + pulse*.5) + ")"; g.lineWidth = 1.5; g.setLineDash([w*.5, w*.25]); g.lineDashOffset = -t*60*(i % 2 ? 1 : -1);
    g.beginPath(); g.ellipse(bx, sy, w, w*.22, 0, 0, Math.PI*2); g.stroke(); }
  g.setLineDash([]); for(let k = 0; k < 12; k++){ const ang = k/12*Math.PI*2 + t*.5, x = bx + Math.cos(ang)*rw; if(Math.sin(ang) < 0) continue; g.strokeStyle = "rgba(0,240,255,.35)"; g.beginPath(); g.moveTo(x, by); g.lineTo(bx + Math.cos(ang)*rw*.65, ty); g.stroke(); }
  g.font = "bold " + Math.max(10, rw*.32) + "px monospace"; g.textAlign = "center"; g.fillStyle = "rgba(255,255,255," + (.6 + .4*Math.sin(t*4)) + ")"; g.fillText("GIBSON", bx, ty - 10); g.textAlign = "left"; g.restore(); }
function cyEvents(g, W, H, t){ const e = cyEv(t); if(!e || e.gap) return; g.save(); try{ cyEvent(g, W, H, t, e); }catch{} g.restore(); }   /* a drawing error never leaves the canvas state behind */
/* The 0day PoC punk Acid Burn (Hackers 1995) dancing chibi: roams across the screen on rollerblades, dances on the beat,
   hacks on a clear-plastic 1995 laptop, flashes a 2600 Hz blue box, does jump-spins & shades poses, and stays visible inside
   fullscreen too (reparented into document.fullscreenElement). Always pointer-events:none. */
const CHIBI = { skin:"#fae0d4", hair:"#12131c", hair2:"#282b3e", line:"#0a0912", jacket:"#161822", jacket2:"#2e3248", top:"#c01638", skirt:"#1b1926", silver:"#dce6f5", trim:"#38f5ff", pink:"#ff3e88", eye1:"#1a6b54", eye2:"#5ce8ae", lip:"#9c1434" };
const CHIBI_TAGS = ["ACID BURN · 0DAY POC", "GIBSON2SHELL · CVSS 10.0", "PAYPHONE2SHELL · CVE-1995", "CRASH AND BURN · 1995", "KP 141 ST · 2600 HZ", "MESS WITH THE BEST ♪", "COOKIE2SHELL · RCE", "RISC IS GOOD · ROOT #"];
const CHIBI_ACTS = ["dance", "hack", "phreak", "jump", "shades"];
const chibi = { x:null, tx:null, dir:-1, act:"dance", t0:0, dur:5.5, last:0, n:0 };
function chibiCanvas(){
  const host = document.fullscreenElement || document.body;
  let c = $("#htpchibi");
  if(!c){
    c = Object.assign(document.createElement("canvas"), { id:"htpchibi" });
    c.title = "Click Acid Burn for 0day hop!";
    c.onclick = () => {
      if(!cyber.on) return;
      chibi.act = "jump"; chibi.t0 = performance.now()/1000; chibi.dur = 3.2; chibi.n++;
      cyberSfx("password");
    };
    host.append(c);
  }
  else if(c.parentElement !== host) host.append(c);
  return c;
}
function chibiDraw(now){ const c = chibiCanvas(); if(!cyber.on){ c.style.display = "none"; chibi.last = 0; return; } c.style.display = "block";
  const vw = Math.max(320, document.fullscreenElement ? screen.width : innerWidth), vh = Math.max(320, document.fullscreenElement ? screen.height : innerHeight);
  const compact = vw <= 600 || (typeof phone !== "undefined" && phone);
  const hpx = compact ? Math.round(Math.max(112, Math.min(156, vw*.35, vh*.20))) : Math.round(Math.max(195, Math.min(310, vh*.30)));
  const wpx = Math.round(hpx*1.04), dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(wpx*dpr), H = Math.round(hpx*dpr);
  if(c.width !== W || c.height !== H){ c.width = W; c.height = H; c.style.width = wpx + "px"; c.style.height = hpx + "px"; }
  const t = now/1000, dt = chibi.last ? Math.min(.06, (now - chibi.last)/1000) : 0; chibi.last = now;
  const padX = compact ? 6 : 12, minX = padX, maxX = Math.max(minX, vw - wpx - padX);
  if(chibi.x == null){ chibi.x = maxX - (compact ? 4 : 8); chibi.t0 = t; chibi.act = "dance"; chibi.dur = 5.5; chibi.dir = -1; }
  chibi.x = Math.max(minX, Math.min(maxX, chibi.x));
  if(chibi.act === "skate"){
    const dx = (chibi.tx ?? minX) - chibi.x, spd = Math.max(155, vw*.21);
    if(Math.abs(dx) <= spd*dt + 6){
      chibi.x = chibi.tx; chibi.act = CHIBI_ACTS[chibi.n++ % CHIBI_ACTS.length]; chibi.t0 = t; chibi.dur = 4.8 + (chibi.n % 3)*1.1;
      chibi.dir = chibi.x < vw/2 ? 1 : -1;
    } else { chibi.dir = dx >= 0 ? 1 : -1; chibi.x += chibi.dir*spd*dt; }
  } else if(t - chibi.t0 > chibi.dur){
    /* skate to a fresh spot across the screen */
    const slots = [minX + padX, Math.round((minX + maxX)*.28), Math.round((minX + maxX)*.52), Math.round((minX + maxX)*.76), maxX - padX].filter(sx => Math.abs(sx - chibi.x) > Math.max(compact ? 48 : 120, (maxX - minX)*.26));
    chibi.tx = slots.length ? slots[Math.floor(Math.random()*slots.length)] : (chibi.x > vw/2 ? minX + padX : maxX - padX);
    chibi.dir = chibi.tx >= chibi.x ? 1 : -1; chibi.act = "skate"; chibi.t0 = t;
  }
  c.style.transform = `translate3d(${Math.round(chibi.x)}px,0,0)`;
  const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  const k = H/370; g.translate(W/2, H - 36*k); g.scale(k, k); chibiPose(g, t); return { W, H }; }
function chibiPose(g, t){ const C = CHIBI, act = chibi.act, per = stp.P > .25 && stp.P < 1.5 ? stp.P : .46875, bt = t/per, bi = Math.floor(bt), bp = bt - bi;
  const bounce = Math.pow(Math.sin(Math.PI*bp), 2), side = bi % 2 ? 1 : -1, localT = t - chibi.t0;
  const skate = act === "skate", hack = act === "hack", phreak = act === "phreak", jump = act === "jump", shades = act === "shades" || skate || hack;
  const jumpH = jump ? Math.pow(Math.sin(Math.PI*bp), 1.4)*38 : 0;
  const danceSub = Math.floor(bi/4) % 2;
  const sway = skate ? chibi.dir*.14 : hack ? Math.sin(t*14)*.03 : Math.sin(bt*Math.PI)*(act === "dance" ? .13 : .07);
  const hipX = skate ? 0 : Math.sin(bt*Math.PI)*(act === "dance" ? 11 : 4);
  const happy = jump || (act === "dance" && bi % 4 === 3);
  g.lineJoin = "round"; g.lineCap = "round"; g.lineWidth = 2.6; g.strokeStyle = C.line;
  const shape = (fn, fill) => { g.beginPath(); fn(); g.fillStyle = fill; g.fill(); g.stroke(); };
  /* neon beat ring & floor shadow */
  g.save(); g.strokeStyle = skate ? "rgba(255,62,136,.55)" : "rgba(56,245,255," + (.24 + bounce*.42) + ")"; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(hipX*.4, 2, (52 + bounce*12)*(1 - jumpH*.006), 9 + bounce*2, 0, 0, 7); g.stroke();
  g.fillStyle = "rgba(0,0,0,.38)"; g.beginPath(); g.ellipse(hipX*.4, 2, (46 - bounce*5)*(1 - jumpH*.008), 7, 0, 0, 7); g.fill(); g.restore();
  /* skate heel sparks or floating 0day particles */
  g.save();
  if(skate){ for(let i = 0; i < 6; i++){ const p = (t*2.4 + i*.17) % 1, sx = -chibi.dir*(22 + p*62), sy = -4 - Math.sin(p*Math.PI)*24 - (i % 3)*5;
      g.globalAlpha = (1 - p)*.9; g.fillStyle = i % 2 ? C.trim : C.pink; g.fillRect(sx, sy, 5*(1 - p) + 1.5, 2.5); } }
  else { for(let i = 0; i < 4; i++){ const ph = (t*.78 + i*.25) % 1, sy = -44 - ph*248, sx = (i % 2 ? 1 : -1)*(68 + Math.sin(t*2.4 + i*2)*16);
      g.globalAlpha = Math.sin(ph*Math.PI)*.88; g.fillStyle = i % 2 ? C.trim : C.pink; g.font = "bold 16px monospace"; g.textAlign = "center";
      g.fillText(hack ? ["01", "FF", "A9", "2S"][i] : phreak ? ["2600", "KP", "ST", "♪"][i] : ["♪", "★", "🤘", "01"][i], sx, sy); } }
  g.restore();
  /* body group (flips horizontally to face travel direction when skating) */
  g.save(); if(skate && chibi.dir < 0) g.scale(-1, 1);
  /* legs + chunky punk combat boots OR glowing 1995 rollerblades */
  const lift = jump ? 16 : skate ? Math.abs(Math.sin(t*7))*11 : bounce*12;
  const lx = -15 + hipX*.35 - (skate ? Math.sin(t*7)*9 : side*4), rx = 15 + hipX*.35 + (skate ? Math.sin(t*7)*9 : -side*4);
  for(const [x, up, idx] of [[lx, (skate ? Math.sin(t*7) > 0 : side < 0) ? lift : 0, 0], [rx, (skate ? Math.sin(t*7) <= 0 : side > 0) ? lift : 0, 1]]){
    const y0 = -up - jumpH*.7;
    shape(() => g.rect(x - 7, -58 + y0, 14, 34), "#242230");   /* dark punk tights */
    shape(() => g.rect(x - 8, -28 + y0, 16, 20), C.jacket);    /* combat boot shaft */
    shape(() => g.ellipse(x + (idx ? 3 : -3), -8 + y0, 13, 7, 0, 0, 7), "#0e0e15");   /* chunky sole */
    g.save(); g.strokeStyle = C.silver; g.lineWidth = 1.6; for(let l = 0; l < 3; l++){ g.beginPath(); g.moveTo(x - 4, -24 + l*5 + y0); g.lineTo(x + 4, -24 + l*5 + y0); g.stroke(); } g.restore();
    if(skate){ g.save(); for(const wx of [-9, -3, 3, 9]){ g.fillStyle = C.trim; g.strokeStyle = C.line; g.lineWidth = 1.4; g.beginPath(); g.arc(x + wx, -1 + y0, 3.8, 0, 7); g.fill(); g.stroke(); } g.restore(); }
  }
  g.save(); g.translate(hipX, -bounce*10 - jumpH); g.rotate(sway);
  const hy = -196, R = 62;
  /* dark plaid-accented punk mini skirt + studded belt */
  shape(() => { g.moveTo(-25, -108); g.quadraticCurveTo(-34, -84, -52, -55); g.quadraticCurveTo(0, -45, 52, -55); g.quadraticCurveTo(34, -84, 25, -108); g.closePath(); }, C.skirt);
  g.save(); g.strokeStyle = C.top; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-49, -61); g.quadraticCurveTo(0, -51, 49, -61); g.stroke();
  g.strokeStyle = "#35304a"; g.lineWidth = 1.8; for(const px of [-26, -8, 8, 26]){ g.beginPath(); g.moveTo(px*.48, -98); g.lineTo(px, -55); g.stroke(); } g.restore();
  /* crimson crop top + open black leather moto jacket with angled lapels & silver zipper */
  shape(() => { g.moveTo(-23, -134); g.lineTo(23, -134); g.lineTo(25, -100); g.lineTo(-25, -100); g.closePath(); }, C.top);
  shape(() => { g.moveTo(-27, -134); g.lineTo(-6, -134); g.lineTo(-10, -96); g.lineTo(-32, -96); g.closePath(); }, C.jacket);
  shape(() => { g.moveTo(27, -134); g.lineTo(6, -134); g.lineTo(10, -96); g.lineTo(32, -96); g.closePath(); }, C.jacket);
  /* sharp moto lapels & diagonal silver zipper */
  shape(() => { g.moveTo(-6, -134); g.lineTo(-21, -126); g.lineTo(-10, -112); g.closePath(); g.moveTo(6, -134); g.lineTo(21, -126); g.lineTo(10, -112); g.closePath(); }, C.jacket2);
  g.save(); g.strokeStyle = C.silver; g.lineWidth = 2; g.beginPath(); g.moveTo(14, -124); g.lineTo(22, -100); g.stroke();
  /* studded silver belt */
  g.fillStyle = "#111"; g.fillRect(-27, -103, 54, 7); g.fillStyle = C.silver; for(let sx = -22; sx <= 22; sx += 9) g.fillRect(sx - 2, -101, 4, 3);
  /* silver choker with central ring */
  g.fillStyle = "#111"; g.fillRect(-13, -140, 26, 6); g.strokeStyle = C.silver; g.lineWidth = 2; g.beginPath(); g.arc(0, -136, 4, 0, 7); g.stroke(); g.restore();
  /* expressive punk arms */
  const arm = (sx, mode) => { const shx = sx*25, shy = -124; let ex, ey, hx, hy2;
    if(mode === "caramel"){ ex = sx*54; ey = -142 - bounce*6; hx = sx*48; hy2 = -194 - bounce*10; }
    else if(mode === "horns" || mode === "peace"){ ex = sx*60; ey = -134 - bounce*6; hx = sx*74; hy2 = -182 - bounce*12; }
    else if(mode === "type"){ ex = sx*38; ey = -104; hx = sx*22; hy2 = -104 - (Math.sin(t*28 + sx*2) > 0 ? 7 : 0); }
    else if(mode === "box"){ ex = sx*54; ey = -126; hx = sx*66; hy2 = -156 - bounce*4; }
    else if(mode === "hip"){ ex = sx*46; ey = -106; hx = sx*28; hy2 = -94; }
    else if(mode === "skate"){ const p = Math.sin(t*7)*sx; ex = sx*42; ey = -102 + p*14; hx = sx*54; hy2 = -88 + p*24; }
    else { ex = sx*42; ey = -96 + bounce*4; hx = sx*48; hy2 = -72; }
    g.save(); g.lineWidth = 13; g.strokeStyle = C.line; g.beginPath(); g.moveTo(shx, shy); g.quadraticCurveTo(ex, ey, hx, hy2); g.stroke(); g.lineWidth = 8.5; g.strokeStyle = C.jacket; g.stroke(); g.restore();
    shape(() => g.arc(hx, hy2, 7.2, 0, 7), C.skin);
    if(mode === "horns"){ g.save(); g.strokeStyle = C.line; g.lineWidth = 3; g.beginPath(); g.moveTo(hx - 6, hy2 - 5); g.lineTo(hx - 9, hy2 - 19); g.moveTo(hx + 6, hy2 - 5); g.lineTo(hx + 9, hy2 - 19); g.stroke(); g.restore(); }
    else if(mode === "peace"){ g.save(); g.strokeStyle = C.line; g.lineWidth = 3; g.beginPath(); g.moveTo(hx - 2, hy2 - 6); g.lineTo(hx - 7, hy2 - 19); g.moveTo(hx + 2, hy2 - 6); g.lineTo(hx + 7, hy2 - 20); g.stroke(); g.restore(); }
    else if(mode === "box"){   /* Little Blue Box in her hand + 2600 Hz rings! */
      g.save(); g.fillStyle = "#1454c4"; g.strokeStyle = C.trim; g.lineWidth = 1.8; g.fillRect(hx - 10, hy2 - 24, 20, 26); g.strokeRect(hx - 10, hy2 - 24, 20, 26);
      g.fillStyle = "#9be35a"; g.fillRect(hx - 7, hy2 - 21, 14, 5);
      for(let r = 0; r < 3; r++){ const rp = (t*1.8 + r*.33) % 1; g.globalAlpha = (1 - rp)*.85; g.strokeStyle = C.trim; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy2 - 26, 8 + rp*34, Math.PI*1.1, Math.PI*1.9); g.stroke(); } g.restore(); }
  };
  if(skate){ arm(-1, "skate"); arm(1, "skate"); }
  else if(phreak) arm(-1, "hip");
  else if(act === "shades") arm(-1, "hip");
  /* HEAD: Acid Burn (1995) spiky jet-black pixie cut + winged eyeliner + emerald eyes + dark lip */
  g.save(); g.translate(0, hy); g.rotate(skate ? .06 : -sway*.65 + Math.sin(bt*Math.PI*.5)*.05);
  /* spiky pixie back silhouette (short cropped nape with choppy spikes) */
  shape(() => { g.moveTo(-R - 6, 12); g.lineTo(-R - 14, -4); g.lineTo(-R - 3, -18); g.lineTo(-R - 12, -36); g.lineTo(-R + 12, -52);
    g.lineTo(-16, -R - 14); g.lineTo(0, -R - 4); g.lineTo(18, -R - 16); g.lineTo(34, -R + 4); g.lineTo(R + 12, -32);
    g.lineTo(R + 2, -16); g.lineTo(R + 13, 0); g.lineTo(R + 2, 16); g.quadraticCurveTo(0, 34, -R - 6, 12); g.closePath(); }, C.hair2);
  shape(() => g.arc(0, 4, R - 4, 0, 7), C.skin);
  /* face */
  const blink = !happy && !shades && bt % 6 > 5.85;
  for(const sx of [-1, 1]){ const ex = sx*23, ey = 12;
    if(happy || blink){ g.save(); g.lineWidth = 3.2; g.beginPath(); if(happy){ g.moveTo(ex - 11, ey + 3); g.quadraticCurveTo(ex, ey - 9, ex + 11, ey + 3); } else { g.moveTo(ex - 11, ey); g.quadraticCurveTo(ex, ey + 6, ex + 11, ey); } g.stroke(); g.restore(); continue; }
    const ir = g.createLinearGradient(0, ey - 14, 0, ey + 14); ir.addColorStop(0, C.eye1); ir.addColorStop(1, C.eye2);
    g.fillStyle = "#fff"; g.beginPath(); g.ellipse(ex, ey, 11.5, 14.5, 0, 0, 7); g.fill();
    g.fillStyle = ir; g.beginPath(); g.ellipse(ex, ey + 2, 9, 12, 0, 0, 7); g.fill();
    g.fillStyle = "#0b1a14"; g.beginPath(); g.ellipse(ex, ey + 3, 4.2, 6.2, 0, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(ex + 3.5, ey - 4.5, 3.4, 0, 7); g.arc(ex - 3, ey + 6, 1.7, 0, 7); g.fill();
    /* sharp 90s winged black eyeliner */
    g.save(); g.lineWidth = 3.6; g.strokeStyle = "#08070d"; g.beginPath(); g.moveTo(ex - sx*12, ey - 10); g.quadraticCurveTo(ex, ey - 18, ex + sx*16, ey - 14); g.stroke(); g.restore(); }
  /* dark berry punk smile / smirk */
  shape(() => { if(happy){ g.moveTo(-9, 35); g.quadraticCurveTo(0, 48, 9, 35); g.closePath(); } else if(phreak){ g.arc(0, 38, 4.5, 0, 7); } else { g.moveTo(-10, 37); g.quadraticCurveTo(2, 43, 12, 34); g.quadraticCurveTo(1, 39, -10, 37); } }, C.lip);
  g.save(); g.globalAlpha = .34; g.fillStyle = "#ff6e98"; for(const sx of [-1, 1]){ g.beginPath(); g.ellipse(sx*38, 29, 8.5, 4.2, 0, 0, 7); g.fill(); } g.restore();
  /* choppy jet-black Angelina pixie bangs + subtle cyan highlight streaks */
  const hg = g.createLinearGradient(0, -R - 10, 0, 26); hg.addColorStop(0, C.hair2); hg.addColorStop(1, C.hair);
  shape(() => { g.moveTo(-R + 2, 16); g.quadraticCurveTo(-R - 8, -R + 10, -24, -R - 4); g.lineTo(-10, -R - 14); g.lineTo(4, -R - 4);
    g.lineTo(22, -R - 12); g.quadraticCurveTo(R + 8, -R + 8, R - 2, 16);
    g.lineTo(R - 14, -4); g.lineTo(R - 22, 8); g.lineTo(R - 30, -18); g.lineTo(10, -4); g.lineTo(2, -22); g.lineTo(-12, 0);
    g.lineTo(-24, -20); g.lineTo(-34, 4); g.lineTo(-R + 14, -6); g.closePath(); }, hg);
  g.save(); g.strokeStyle = "rgba(56,245,255,.35)"; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-26, -34); g.quadraticCurveTo(-8, -46, 12, -36); g.stroke(); g.restore();
  /* 90s wrap-around cyber sunglasses (drop down during skate / hack / shades!) */
  if(shades){ const drop = act === "shades" ? Math.min(1, localT*2.8) : 1, sy = -36 + drop*48;
    g.save(); g.fillStyle = "rgba(8,12,20,.92)"; g.strokeStyle = C.silver; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(-44, sy - 6); g.lineTo(-6, sy - 6); g.lineTo(-4, sy + 10); g.quadraticCurveTo(-24, sy + 15, -42, sy + 7); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(44, sy - 6); g.lineTo(6, sy - 6); g.lineTo(4, sy + 10); g.quadraticCurveTo(24, sy + 15, 42, sy + 7); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-6, sy - 2); g.lineTo(6, sy - 2); g.stroke();
    g.strokeStyle = C.trim; g.lineWidth = 2; g.beginPath(); g.moveTo(-36, sy - 1); g.lineTo(-22, sy + 7); g.moveTo(14, sy - 1); g.lineTo(28, sy + 7); g.stroke(); g.restore(); }
  g.restore();
  /* foreground arms + 1995 clear-plastic cyber laptop when hacking */
  if(hack){
    g.save(); const lx0 = -36, ly0 = -102;
    g.fillStyle = "rgba(30,240,255,.22)"; g.strokeStyle = C.trim; g.lineWidth = 2;
    g.beginPath(); g.moveTo(lx0, ly0); g.lineTo(lx0 + 72, ly0); g.lineTo(lx0 + 62, ly0 - 44); g.lineTo(lx0 + 10, ly0 - 44); g.closePath(); g.fill(); g.stroke();   /* translucent lid */
    g.fillStyle = "rgba(10,255,140,.35)"; g.fillRect(lx0 + 14, ly0 - 38, 44, 28);
    g.fillStyle = "#182438"; g.strokeStyle = C.silver; g.fillRect(lx0 - 4, ly0, 80, 9); g.strokeRect(lx0 - 4, ly0, 80, 9); g.restore();
    arm(-1, "type"); arm(1, "type");
  } else if(phreak){ arm(1, "box"); }
  else if(jump){ arm(-1, "peace"); arm(1, "peace"); }
  else if(act === "shades"){ arm(1, "horns"); }
  else if(act === "dance"){ if(danceSub === 0){ arm(-1, "caramel"); arm(1, "caramel"); } else { arm(-1, "horns"); arm(1, "horns"); } }
  g.restore(); g.restore();
  /* 0day PoC terminal badge pill right below her feet (always upright & readable!) */
  const tag = act === "hack" ? "> ./gibson2shell.sh --root" : act === "phreak" ? "TX: 2600 Hz · KP 141 ST" : act === "skate" ? "CYBERDELIA · ROLLERBLADE2SHELL" : CHIBI_TAGS[Math.floor(bi/8) % CHIBI_TAGS.length];
  g.save(); g.font = "bold 12px Consolas,monospace"; g.textAlign = "center";
  const tw = Math.min(310, g.measureText(tag).width + 20);
  g.fillStyle = "rgba(6,10,22,.88)"; g.strokeStyle = skate ? "rgba(255,62,136,.9)" : "rgba(56,245,255,.88)"; g.lineWidth = 1.6;
  g.beginPath(); g.roundRect(-tw/2, 10, tw, 20, 4); g.fill(); g.stroke();
  g.fillStyle = skate ? "#ff9ce0" : "#7affd4"; g.fillText(tag, 0, 24); g.restore(); }
function cyEvent(g, W, H, t, e){ const u = Math.max(0, Math.min(1, (t - e.t0)/e.dur)), portrait = H > W*1.05, s = portrait ? Math.min(W/500, H/720) : Math.min(W, H*1.6)/900;
  if(e.k === "garbage"){   /* a file icon tumbling past, trailing bits */
    const p = ease(u), x = W*(.15 + .7*p), y = H*(.35 + .15*Math.sin(u*Math.PI*2)), sc = s*(.6 + 1.6*u), r = u*Math.PI*1.6;
    for(let i = 1; i < 14; i++){ const q = Math.max(0, u - i*.02), xx = W*(.15 + .7*ease(q)), yy = H*(.35 + .15*Math.sin(q*Math.PI*2)); g.fillStyle = "rgba(0,255,140," + (.5 - i*.035) + ")"; g.font = (10*sc) + "px monospace"; g.fillText(i % 2 ? "1" : "0", xx - 40*sc, yy); }
    g.translate(x, y); g.rotate(Math.sin(r)*.5); g.scale(sc, sc);
    g.fillStyle = "rgba(10,30,20,.88)"; g.strokeStyle = "#3cff9a"; g.lineWidth = 2; g.beginPath(); g.moveTo(-42, -54); g.lineTo(22, -54); g.lineTo(42, -34); g.lineTo(42, 54); g.lineTo(-42, 54); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(22, -54); g.lineTo(22, -34); g.lineTo(42, -34); g.stroke();
    g.fillStyle = "#3cff9a"; g.font = "bold 13px monospace"; g.textAlign = "center"; g.fillText("GARBAGE", 0, 2); g.font = "8px monospace"; g.fillText("4.2 KB · WORM", 0, 18);
    for(let i = 0; i < 4; i++){ g.fillRect(-28, -36 + i*7, 30 + ((i*13) % 20), 2); } }
  if(e.k === "smiley"){   /* Hackers (1995) smoking pirate skull/smiley virus: eyepatch, red bandana, gold tooth & curling cigarette smoke */
    const a = ease(u*5)*ease((1 - u)*4), r = s*(portrait ? (34 + 92*ease(u*1.3)) : (46 + 150*ease(u*1.3))), x = W*(.5 + .22*Math.sin(u*4.5)), y = H*(.46 + .07*Math.cos(u*6.5)), wob = Math.sin(t*8)*.11;
    g.globalAlpha = a; g.save(); g.translate(x, y); g.rotate(wob);
    /* bandana knot tails fluttering to the right */
    const fl = Math.sin(t*14)*r*.08;
    g.fillStyle = "#c8182e"; g.strokeStyle = "#111"; g.lineWidth = Math.max(2, r*.045);
    g.beginPath(); g.moveTo(r*.75, -r*.48); g.quadraticCurveTo(r*1.25, -r*.62 + fl, r*1.32, -r*.32 + fl); g.lineTo(r*.88, -r*.34); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(r*.78, -r*.42); g.quadraticCurveTo(r*1.28, -r*.22 - fl, r*1.22, r*.04 - fl); g.lineTo(r*.84, -r*.24); g.closePath(); g.fill(); g.stroke();
    /* skull / grinning pirate head */
    const fg = g.createRadialGradient(-r*.2, -r*.2, r*.1, 0, 0, r); fg.addColorStop(0, "#fff258"); fg.addColorStop(1, "#e8b416");
    g.fillStyle = fg; g.strokeStyle = "#0b0b10"; g.lineWidth = r*.06; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
    /* red pirate bandana across brow */
    g.fillStyle = "#d91c34"; g.beginPath(); g.arc(0, 0, r*1.01, Math.PI*1.08, Math.PI*1.92); g.quadraticCurveTo(0, -r*.22, -r*.96, -r*.26); g.closePath(); g.fill(); g.stroke();
    /* tiny white X-bones badge on bandana */
    g.strokeStyle = "#fff"; g.lineWidth = Math.max(1.5, r*.045);
    g.beginPath(); g.moveTo(-r*.16, -r*.72); g.lineTo(r*.16, -r*.52); g.moveTo(r*.16, -r*.72); g.lineTo(-r*.16, -r*.52); g.stroke();
    /* diagonal eyepatch strap + black eyepatch over left eye */
    g.strokeStyle = "#0a0a0f"; g.lineWidth = Math.max(2, r*.065); g.beginPath(); g.moveTo(-r*.86, -r*.34); g.lineTo(r*.68, -r*.44); g.stroke();
    g.fillStyle = "#0d0d14"; g.beginPath(); g.ellipse(-r*.34, -r*.12, r*.23, r*.2, -.12, 0, 7); g.fill(); g.stroke();
    /* wicked glowing right eye + angled pirate brow */
    g.fillStyle = "#111"; g.beginPath(); g.ellipse(r*.34, -r*.12, r*.15, r*.18, 0, 0, 7); g.fill();
    g.fillStyle = "#ff2a48"; g.beginPath(); g.arc(r*.34, -r*.12, r*.065, 0, 7); g.fill();
    g.strokeStyle = "#000"; g.lineWidth = r*.06; g.beginPath(); g.moveTo(r*.14, -r*.3); g.lineTo(r*.54, -r*.22); g.stroke();
    /* wide toothy pirate grin + gleaming gold tooth */
    g.fillStyle = "#12090d"; g.beginPath(); g.arc(0, r*.12, r*.56, .12*Math.PI, .88*Math.PI); g.quadraticCurveTo(0, r*.3, -r*.52, r*.33); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#f4f6fa"; for(let i = -2; i <= 2; i++){ g.fillStyle = i === 1 ? "#ffd73a" : "#f4f6fa"; g.fillRect(i*r*.16 - r*.065, r*.28, r*.13, r*.15); }
    /* lit cigarette clamped in corner of grin + pulsing ember + curling smoke puffs */
    const cx0 = r*.42, cy0 = r*.42, cx1 = r*1.04, cy1 = r*.22;
    g.strokeStyle = "#f0ede6"; g.lineWidth = Math.max(3, r*.1); g.lineCap = "butt"; g.beginPath(); g.moveTo(cx0, cy0); g.lineTo(cx1, cy1); g.stroke();
    g.strokeStyle = "#d4843a"; g.beginPath(); g.moveTo(cx0, cy0); g.lineTo(cx0 + (cx1 - cx0)*.24, cy0 + (cy1 - cy0)*.24); g.stroke();
    g.fillStyle = Math.sin(t*16) > 0 ? "#ff521a" : "#ffae24"; g.beginPath(); g.arc(cx1, cy1, r*.06, 0, 7); g.fill();
    for(let i = 0; i < 6; i++){ const sp = (t*.9 + i*.17) % 1, sx = cx1 + sp*r*.35 + Math.sin(t*4 + i*2)*r*.14, sy = cy1 - sp*r*1.15;
      g.fillStyle = "rgba(185,225,255," + ((1 - sp)*.45) + ")"; g.beginPath(); g.arc(sx, sy, r*(.06 + sp*.18), 0, 7); g.fill(); }
    g.restore();
    if(Math.sin(t*8) > 0){ g.font = "bold " + (24*s) + "px monospace"; g.textAlign = "center"; g.fillStyle = "#ff2a5a"; g.fillText("PIRATE VIRUS DETECTED · MESS WITH THE BEST", W/2, H*.86, W - 24*s); g.textAlign = "left"; } }
  if(e.k === "cookie"){   /* Hackers (1995) Cookie Monster virus: draining RAM bar, chomping blue monster, crumbs & typing 'cookie' */
    const a = ease(u*6)*ease((1 - u)*5), bw = 470*s, bh = 228*s, x = W/2 - bw/2, y = H*.50 - bh/2, fed = u > .44, done = u > .84;
    g.globalAlpha = a; g.fillStyle = "rgba(4,8,20,.94)"; g.fillRect(x, y, bw, bh); g.strokeStyle = done ? "#3cff9a" : "#38a8ff"; g.lineWidth = 2; g.strokeRect(x, y, bw, bh);
    g.fillStyle = done ? "#3cff9a" : "#2478ff"; g.fillRect(x, y, bw, 22*s);
    g.font = "bold " + (12*s) + "px monospace"; g.fillStyle = done ? "#001a08" : "#fff"; g.fillText("GIBSON DAEMON · COOKIE MONSTER VIRUS", x + 10*s, y + 15*s, bw - 20*s);
    /* RAM bar eaten by the monster, restored once fed */
    const ram = done ? 1 : fed ? Math.min(1, .2 + (u - .44)/.4*.8) : Math.max(.18, 1 - u*1.9);
    g.fillStyle = "#101828"; g.fillRect(x + 14*s, y + 32*s, bw - 28*s, 14*s); g.strokeStyle = "#386898"; g.strokeRect(x + 14*s, y + 32*s, bw - 28*s, 14*s);
    g.fillStyle = ram < .45 ? "#ff3058" : done ? "#3cff9a" : "#38d8ff"; g.fillRect(x + 15*s, y + 33*s, (bw - 30*s)*ram, 12*s);
    g.fillStyle = "#d8ecff"; g.font = "bold " + (10*s) + "px monospace"; g.fillText("SYSTEM MEMORY: " + Math.round(ram*64) + " / 64 MB" + (done ? " · RESTORED" : " · BEING EATEN"), x + 20*s, y + 43*s, bw - 34*s);
    /* fuzzy neon-blue chomping Cookie Monster on left */
    const mx = x + 128*s, my = y + 124*s, mr = 50*s, chomp = done ? .18 : .14 + Math.abs(Math.sin(t*14))*.58;
    g.save(); g.translate(mx, my);
    g.fillStyle = "#1670ff"; g.strokeStyle = "#62b6ff"; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, mr, chomp, Math.PI*2 - chomp); g.closePath(); g.fill(); g.stroke();
    /* two big googly eyes bouncing on top */
    for(const [ex, ey, px, py] of [[-14*s, -mr*.82, 4*s, 2*s], [14*s, -mr*.86, -3*s, 3*s]]){
      g.fillStyle = "#fff"; g.strokeStyle = "#081428"; g.lineWidth = 2; g.beginPath(); g.arc(ex, ey, 14*s, 0, 7); g.fill(); g.stroke();
      g.fillStyle = "#05070c"; g.beginPath(); g.arc(ex + px + Math.sin(t*9)*2*s, ey + py, 5.5*s, 0, 7); g.fill(); }
    g.restore();
    /* detailed chocolate-chip cookie sliding into his jaws & losing jagged bites with flying crumbs */
    const ckProg = fed ? Math.min(1, (u - .44)/.38) : 0, ckX = x + (318 - ckProg*136)*s, ckY = my, ckR = 44*s;
    if(!done){
      const cc = cyber.ck ||= document.createElement("canvas"); cc.width = cc.height = 140; const k = cc.getContext("2d"); k.clearRect(0, 0, 140, 140);
      const cg = k.createRadialGradient(58, 56, 10, 70, 70, 62); cg.addColorStop(0, "#e5aa56"); cg.addColorStop(1, "#a66824");
      k.fillStyle = cg; k.strokeStyle = "#5c3410"; k.lineWidth = 4; k.beginPath(); k.arc(70, 70, 58, 0, 7); k.fill(); k.stroke();
      k.fillStyle = "#3b1c0a"; for(const [cx, cy, cr] of [[46,48,7],[88,44,6],[66,70,8],[96,76,7],[48,92,7],[74,102,6],[36,70,5],[72,38,5]]){ k.beginPath(); k.arc(cx, cy, cr, 0, 7); k.fill(); }
      const bites = Math.floor(ckProg*6); k.globalCompositeOperation = "destination-out";
      for(let i = 0; i < bites; i++){ k.beginPath(); k.arc(24 + i*14, 52 + (i % 2)*32, 22, 0, 7); k.fill(); }
      k.globalCompositeOperation = "source-over";
      g.drawImage(cc, ckX - ckR, ckY - ckR, ckR*2, ckR*2);
      if(fed) for(let i = 0; i < 8; i++){ const cp = (t*2.8 + i*.13) % 1; g.fillStyle = i % 2 ? "#e2a24a" : "#3b1c0a";
        g.fillRect(mx + 38*s + Math.cos(i*1.1)*cp*52*s, my + Math.sin(i*1.9)*cp*44*s + cp*cp*28*s, 4*s, 4*s); }
    }
    /* bottom prompt: GIVE ME A COOKIE -> typing 'cookie' -> NOM NOM NOM */
    const typed = fed ? "cookie".slice(0, Math.min(6, Math.floor((u - .44)*28))) : "";
    g.fillStyle = "rgba(0,12,24,.9)"; g.fillRect(x + 14*s, y + bh - 40*s, bw - 28*s, 28*s);
    g.strokeStyle = done ? "#3cff9a" : "#38a8ff"; g.strokeRect(x + 14*s, y + bh - 40*s, bw - 28*s, 28*s);
    g.font = "bold " + (14*s) + "px monospace"; g.fillStyle = done ? "#3cff9a" : "#7dfc9a";
    g.fillText(done ? "> NOM NOM NOM · COOKIE ACCEPTED · SYSTEM OK" : fed ? "> TYPE 'COOKIE': " + typed + (Math.sin(t*10) > 0 ? "_" : "") : "> GIVE ME A COOKIE!! (TYPE 'COOKIE', YOU IDIOT!)", x + 22*s, y + bh - 21*s, bw - 38*s); }
  if(e.k === "password"){   /* the four classic Hackers (1995) passwords: love, secret, sex, god */
    const a = ease(u*8)*ease((1 - u)*6), bw = 360*s, bh = 150*s, x = W/2 - bw/2, y = H*.58 - bh/2, tries = ["love", "secret", "sex", "god"], step = Math.min(3, Math.floor(u*4.6)), local = u*4.6 - step;
    g.globalAlpha = a; g.fillStyle = "rgba(0,8,4,.92)"; g.fillRect(x, y, bw, bh); g.strokeStyle = "#3cff9a"; g.lineWidth = 2; g.strokeRect(x, y, bw, bh); g.fillStyle = "#3cff9a"; g.fillRect(x, y, bw, 20*s);
    g.font = "bold " + (13*s) + "px monospace"; g.fillStyle = "#001a08"; g.fillText("GIBSON · SECURE LOGIN", x + 10*s, y + 14*s, bw - 20*s);
    g.fillStyle = "#3cff9a"; g.font = (16*s) + "px monospace"; g.fillText("USER:     ADMIN", x + 14*s, y + 48*s, bw - 28*s);
    const word = tries[step], typed = word.slice(0, Math.max(0, Math.floor(local*word.length*1.6)));
    g.fillText("PASSWORD: " + typed + (Math.sin(t*8) > 0 ? "_" : ""), x + 14*s, y + 78*s, bw - 28*s);
    if(local > .7 || step === 3 && u > .9){ const ok = step === 3; g.font = "bold " + (20*s) + "px monospace"; g.fillStyle = ok ? "#3cff9a" : "#ff2a5a"; g.fillText(ok ? "ACCESS GRANTED" : "ACCESS DENIED", x + 14*s, y + 120*s, bw - 28*s);
      if(ok){ g.globalAlpha = a*.15*(1 + Math.sin(t*12)); g.fillStyle = "#3cff9a"; g.fillRect(0, 0, W, H); } } }
  if(e.k === "twoshell"){   /* deadpan 2Shell 0day branding parody + real DayAmp egg vector */
    const a = ease(u*7)*ease((1 - u)*6), bw = 470*s, bh = 196*s, x = W/2 - bw/2, y = H*.52 - bh/2;
    const nm = TWOSHELL_NAMES[(e.idx + Math.floor(u*2)) % TWOSHELL_NAMES.length], vec = TWOSHELL_VECTORS[e.idx % TWOSHELL_VECTORS.length];
    g.globalAlpha = a; g.fillStyle = "rgba(8,4,18,.93)"; g.fillRect(x, y, bw, bh); g.strokeStyle = "#ff4fd8"; g.lineWidth = 2; g.strokeRect(x, y, bw, bh);
    g.fillStyle = "#ff4fd8"; g.fillRect(x, y, bw, 22*s);
    g.font = "bold " + (12*s) + "px monospace"; g.fillStyle = "#16021a"; g.fillText("CVE-1995-2600 · CRITICAL 0DAY ADVISORY", x + 10*s, y + 15*s, bw - 20*s);
    g.fillStyle = "#ff2a5a"; g.fillRect(x + bw - 82*s, y + 32*s, 70*s, 22*s);
    g.fillStyle = "#fff"; g.font = "bold " + (12*s) + "px monospace"; g.fillText("CVSS 10.0", x + bw - 77*s, y + 47*s);
    g.fillStyle = "#38f5ff"; g.font = "bold " + (22*s) + "px monospace"; g.fillText(nm, x + 14*s, y + 52*s, bw - 104*s);
    g.fillStyle = "#d8e6ff"; g.font = (13*s) + "px monospace";
    g.fillText("> affected: Ellingson Gibson <= 95.1 (unpatched)", x + 14*s, y + 84*s, bw - 24*s);
    if(u > .22) g.fillText("> PoC: " + nm.toLowerCase() + "_poc.mp4 · logo.svg", x + 14*s, y + 108*s, bw - 24*s);
    if(u > .44){ g.fillStyle = "#7affb0"; g.fillText("> vector: " + vec, x + 14*s, y + 132*s, bw - 24*s); }
    if(u > .66){ g.fillStyle = "#ffe066"; g.font = "bold " + (13*s) + "px monospace"; g.fillText("> exploitability: trivial (remote pre-auth RCE)", x + 14*s, y + 166*s, bw - 24*s); } }
  if(e.k === "davinci"){   /* Da Vinci Virus: Ellingson oil tanker ballast override from Hackers (1995) */
    const a = ease(u*6)*ease((1 - u)*6), bw = 440*s, bh = 185*s, x = W/2 - bw/2, y = H*.54 - bh/2, tilt = Math.sin(u*Math.PI)*.24;
    g.globalAlpha = a; g.fillStyle = "rgba(18,4,8,.92)"; g.fillRect(x, y, bw, bh); g.strokeStyle = "#ff3858"; g.lineWidth = 2; g.strokeRect(x, y, bw, bh);
    g.fillStyle = "#ff3858"; g.fillRect(x, y, bw, 22*s);
    g.font = "bold " + (12*s) + "px monospace"; g.fillStyle = "#fff"; g.fillText("ELLINGSON MINERAL · DA VINCI VIRUS ACTIVE", x + 10*s, y + 15*s, bw - 20*s);
    g.save(); g.translate(x + bw*.5, y + bh*.54); g.rotate(tilt); g.strokeStyle = "#38f5ff"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-110*s, 6*s); g.lineTo(95*s, 6*s); g.lineTo(125*s, -16*s); g.lineTo(-105*s, -16*s); g.closePath(); g.stroke();   /* hull */
    g.strokeRect(-85*s, -36*s, 30*s, 20*s); g.strokeRect(-35*s, -28*s, 95*s, 12*s); g.restore();
    g.strokeStyle = "rgba(56,245,255,.45)"; g.beginPath(); g.moveTo(x + 20*s, y + bh*.64); g.lineTo(x + bw - 20*s, y + bh*.64); g.stroke();
    g.fillStyle = Math.sin(t*10) > 0 ? "#ff4d6a" : "#ffe066"; g.font = "bold " + (14*s) + "px monospace"; g.textAlign = "center";
    g.fillText("TANKER FLEET BALLAST OVERRIDE · CRASH & BURN", x + bw/2, y + bh - 18*s, bw - 24*s); g.textAlign = "left"; }
  if(e.k === "payphone"){   /* Grand Central payphone / phreak intercept referencing DayAmp's new phone eggs */
    const a = ease(u*6)*ease((1 - u)*6), bw = 430*s, bh = 172*s, x = W/2 - bw/2, y = H*.54 - bh/2;
    g.globalAlpha = a; g.fillStyle = "rgba(2,14,18,.92)"; g.fillRect(x, y, bw, bh); g.strokeStyle = "#38f5ff"; g.lineWidth = 2; g.strokeRect(x, y, bw, bh);
    g.fillStyle = "#38f5ff"; g.fillRect(x, y, bw, 22*s);
    g.font = "bold " + (12*s) + "px monospace"; g.fillStyle = "#001820"; g.fillText("GRAND CENTRAL PAYPHONE · PHREAK INTERCEPT", x + 10*s, y + 15*s, bw - 20*s);
    /* pulsing tone sinewave */
    g.strokeStyle = "#7affb0"; g.lineWidth = 1.8; g.beginPath();
    for(let i = 0; i <= 48; i++){ const px = x + 16*s + i/48*(bw - 32*s), py = y + 54*s + Math.sin(i*.65 + t*18)*11*s*Math.sin(i*.2 + t*4); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
    g.fillStyle = "#38f5ff"; g.font = "bold " + (13*s) + "px monospace";
    g.fillText("TX: 2600 Hz · 1700+2200 Hz (6.5536 MHz)", x + 16*s, y + 92*s, bw - 28*s);
    g.fillStyle = "#a4ffcf"; g.font = (12.5*s) + "px monospace";
    g.fillText("TRUNKS: KP 141 ST · KP 1004 ST · KP 1008 ST", x + 16*s, y + 118*s, bw - 28*s);
    g.fillText("OVERSEAS: 2400+2600 → KP2 44 / 81 / 61 ST", x + 16*s, y + 140*s, bw - 28*s);
    g.fillStyle = "#ffe066"; g.fillText("BOXES: bluebox · redbox · silverbox · greenbox", x + 16*s, y + 160*s, bw - 28*s); }
  if(e.k === "overdrive"){
    const a = ease(u*6)*ease((1 - u)*5), cx = W/2, cy = H*.46;
    g.save(); g.globalAlpha = a; g.globalCompositeOperation = "lighter";
    /* radial hyperspeed warp streaks + spinning 3D wireframe Gibson core cube */
    for(let i = 0; i < 28; i++){
      const ang = (i/28)*Math.PI*2 + t*.35, p0 = ((t*1.6 + i*.17) % 1), p1 = Math.min(1, p0 + .22);
      g.strokeStyle = i % 2 ? "#38f5ff" : "#5eff9e"; g.lineWidth = 2*s;
      g.beginPath(); g.moveTo(cx + Math.cos(ang)*p0*W*.55, cy + Math.sin(ang)*p0*H*.55);
      g.lineTo(cx + Math.cos(ang)*p1*W*.65, cy + Math.sin(ang)*p1*H*.65); g.stroke();
    }
    const sz = (portrait ? 54 : 68)*s, ry = t*1.9, rx = t*1.2, verts = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
    const proj = verts.map(([vx, vy, vz]) => {
      const x1 = vx*Math.cos(ry) - vz*Math.sin(ry), z1 = vx*Math.sin(ry) + vz*Math.cos(ry);
      const y2 = vy*Math.cos(rx) - z1*Math.sin(rx), z2 = vy*Math.sin(rx) + z1*Math.cos(rx);
      const k = 3.2/(3.2 - z2);
      return [cx + x1*sz*k, cy + y2*sz*k];
    });
    g.strokeStyle = "#7affd4"; g.lineWidth = 2.4*s;
    for(const [i0, i1] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]){
      g.beginPath(); g.moveTo(proj[i0][0], proj[i0][1]); g.lineTo(proj[i1][0], proj[i1][1]); g.stroke();
    }
    g.font = "bold " + (22*s) + "px monospace"; g.textAlign = "center"; g.fillStyle = "#5ef2ff";
    g.fillText("ZERO COOL // ACID BURN // GIBSON OVERDRIVE", cx, H*.84, W - 24*s); g.textAlign = "left"; g.restore(); }
}
const CY_HUD_BTNS = [["smiley","1 Pirate"],["cookie","2 Cookie"],["password","3 Login"],["twoshell","4 2Shell"],["davinci","5 DaVinci"],["payphone","6 Payphone"],["overdrive","7 Overdrive"]];
function cyberHud(on){
  let h = $("#htphud");
  if(!on){ if(h) h.remove(); return; }
  const host = document.fullscreenElement || document.body;
  if(!h){
    h = document.createElement("div"); h.id = "htphud";
    for(const evName of ["pointerdown", "pointerup", "click", "dblclick"]){
      h.addEventListener?.(evName, ev => ev.stopPropagation());
    }
    const ttl = document.createElement("b"); ttl.textContent = "GIBSON:"; h.append(ttl);
    for(const [k, lbl] of CY_HUD_BTNS){
      const b = document.createElement("button"); b.id = "htp_" + k; b.dataset.cy = k; b.textContent = lbl;
      b.onclick = () => cyberTrigger(k);
      h.append(b);
    }
    const out = document.createElement("button"); out.id = "htp_out"; out.textContent = "Logout [X]";
    out.title = "Logout of the Gibson (X)";
    out.setAttribute?.("aria-label", "Logout of Gibson");
    out.onclick = () => { cyberOff(); flash("Logged out of the Gibson", true); };
    h.append(out);
  }
  if(h.parentElement !== host) host.append(h);
}
addEventListener("keydown", e => {
  if(!cyber.on || e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target) || $("#setup")?.classList.contains("show")) return;
  if(e.key === "x" || e.key === "X" || (e.key === "Escape" && !(typeof idle === "boolean" && idle) && !(typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE.active) && !stage && !fill && !(typeof sngStageOn === "function" && sngStageOn()) && $("#menu")?.style.display !== "block")){
    e.preventDefault(); cyberOff(); flash("Logged out of the Gibson", true); return;
  }
  const idx = Number(e.key) - 1;
  if(idx >= 0 && idx < CY_HUD_BTNS.length){ e.preventDefault(); cyberTrigger(CY_HUD_BTNS[idx][0]); }
}, true);
function cyberOn(ctx, opener, opts){ if(!cyber.towers.length) cyber.towers = cyberTowers(); cyber.album = ctx || null; cyber.opener = opener || null; cyber.seen = false;
  const wantFill = !!(opts && opts.fill) && !fill && !stage && !document.body.classList.contains("pgstage") && !(typeof sngStageOn === "function" && sngStageOn()) && !(typeof mgb === "object" && mgb.fightOn) && typeof setFill === "function";
  if(cyber.on){ if(wantFill){ cyber.autoFill = true; setFill(true); } return; }
  cyber.on = true; cyber.wasWall = wall; cyber.autoFill = false; cyber.last = 0; cyber.ev = null; cyber.evStart = 0; cyber.lastEv = null; cyber.evN = 0; cyber.packets = []; chibi.x = null; chibi.last = 0; chibi.n = 0; document.body.classList.add("cyber"); if(typeof photoSyncDomAttrs === "function") photoSyncDomAttrs(); if(!wall && !stage && !document.body.classList.contains("pgstage")) setWall(true); if(wantFill){ cyber.autoFill = true; setFill(true); } cyberHud(true); if(typeof vizSyncBar === "function") vizSyncBar(); if(typeof fsHudSync === "function") fsHudSync(); requestAnimationFrame(cyberDraw); }
function cyberOff(){ if(!cyber.on) return; const wasAutoFill = !!cyber.autoFill; cyber.autoFill = false; cyber.on = false; cyber.opener = null; chibi.x = null; cyberHud(false); chibiDraw(0); document.body.classList.remove("cyber"); if(typeof photoSyncDomAttrs === "function") photoSyncDomAttrs(); if(wasAutoFill && fill && typeof setFill === "function") setFill(false); if(!cyber.wasWall && wall && themeName !== "ghost" && !kara) setWall(false); if(typeof vizSyncBar === "function") vizSyncBar(); if(typeof fsHudSync === "function") fsHudSync(); }
function setWall(v){
  wall = v; document.body.classList.toggle("wall", v);
  if($("#mdc") && $("#mdo")){ const tgt = v ? $("#wall") : $("#vizhole"); if(tgt) tgt.prepend($("#mdc"), $("#mdo")); }
  $("#v_wall")?.classList.toggle("on", v); sizeViz();
  vizMsg(typeof vizDefaultMsg === "function" ? (v || !(viz || viz2d) ? vizDefaultMsg() : "") : (v ? "WALLPAPER ACTIVE<br>DOUBLE-CLICK FOR FULLSCREEN" : (viz || viz2d ? "" : "CLICK ANYWHERE<br>TO IGNITE MILKDROP")));
  if(typeof paintKara === "function") paintKara();
  if(v){ bgRestore(); if(!viz && !viz2d && !mgb.on && (!ph.on || (typeof photoMilkActive === "function" && photoMilkActive())) && !cyber.on) initViz(); }
  if(typeof vizSyncBar === "function") vizSyncBar();
  if(typeof fsHudSync === "function") fsHudSync();
}
if($("#v_wall")) $("#v_wall").onclick = () => { if(themeName === "ghost" && wall) return flash("Ghost theme needs the wallpaper — pick another theme first"); setWall(!wall); };
/* Streamer mode: the browser's own full-screen notice names the page's address and a page cannot change that notice.
   So with streamer mode on, "full screen" fills the window instead, and F11 (whose notice names no address) does the rest. */
let fill = false;
/* Stage: the step lanes over MilkDrop, nothing else. The lane canvas is moved onto the wallpaper layer (the windows sit
   in a scaled stack that cannot hold a full-height child) and drawn at the screen's own resolution. */
let stage = 0;
function stageRes(){ return Math.max(1, Math.min(4, Math.ceil(innerHeight*(devicePixelRatio || 1)/408))); }
function setStage(v){
  if(!!v === !!stage) return;
  if(v){
    if(typeof idle === "boolean" && idle && typeof idleSet === "function") idleSet(false);
    if(typeof partyStageOn === "function" && partyStageOn() && typeof partyStageSet === "function") partyStageSet(false);
    if(fill) setFill(false);
    if(typeof dayBandOn === "function" && dayBandOn() && typeof setDayBand === "function") setDayBand(false);
    if(typeof sngStageOn === "function" && sngStageOn() && typeof setSingStage === "function") setSingStage(false);
    if(mgb.fightOn && typeof mugenFightExit === "function") mugenFightExit();
  }
  stage = v ? stageRes() : 0; document.body.classList.toggle("stage", !!v); $("#s_stage").classList.toggle("on", !!v);
  if(!wall) (v ? $("#wall") : $("#vizhole")).prepend($("#mdc"), $("#mdo"));
  if(v) $("#wall").append($("#stpcv")); else $("#stp").insertBefore($("#stpcv"), $("#stpstat"));
  sizeViz(); if(v){ bgRestore(); if(!viz && !viz2d && !mgb.on && (!ph.on || (typeof photoMilkActive === "function" && photoMilkActive())) && !cyber.on) initViz(); flash("Stage. Esc or double-click leaves; F11 for the whole screen"); }
  if(typeof fsHudSync === "function") fsHudSync();
}
addEventListener("resize", () => { if(stage) stage = stageRes(); });
/* ---- a MUGEN stage as the backdrop of the stage (in place of MilkDrop) ----
   A stage is a folder or .zip archive with a .def and its .sff (and maybe an .air), or one of DayAmp's built-in
   procedural SFF v2.010 demo stages (Neon Rooftop 1995, Sunset Arcade Pier - original generated pixel art, zero
   commercial rips). Everything runs client-side through StepGen's data-only reader (vendor/stepgen-mugen.js). */
const rawMg = LS.get("ra_mgstage");
const rawMgSway = LS.get("ra_mgsway"), defMgBright = clampNum(LS.get("ra_mgbright"), 0.25, 1.15, 0.9);
const rawMgFrame = LS.get("ra_mgframe"), defMgVoff = Math.round(clampNum(LS.get("ra_mgvoff"), -35, 35, 0));
const rawMgChars = plainArr(LS.get("ra_mgchars")).filter(n => typeof n === "string").slice(0, 24);
const MUGEN_DEMO_STAGES = [
  { id:"neon_rooftop", name:"Neon Rooftop 1995", sub:"Synthwave skyline, pulsing EQ sign & perspective laser deck" },
  { id:"sunset_pier", name:"Sunset Arcade Pier", sub:"Harbor sunset, animated waves & lantern boardwalk" }
];
const MUGEN_DEMO_CHARS = [
  { id:"synth_striker", name:"Kairo-95 (Synth Striker)", sub:"Original cyber-arcade brawler w/ visor glint & energy punch" },
  { id:"beat_breaker", name:"Nova-808 (Beat Breaker)", sub:"Original arcade street-dancer w/ glowing cans & spin kick" }
];
const MUGEN_DEFAULT_CAST = [
  { id:"demo:synth_striker", enabled:true, x:-64, flip:false, scale:1, mode:"auto", pal:0 },
  { id:"demo:beat_breaker", enabled:true, x:64, flip:true, scale:1, mode:"auto", pal:0 }
];
const mgName = v => String(v || "").replace(/[^\w .()'&!+-]/g, "").trim().slice(0, 40);
const mgCharName = v => { const s = mgName(v); return !s || s === "__proto__" || s === "constructor" || s === "prototype" ? "Fighter" : s; };
const mgEsc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
function mugenSanitizeCast(raw, charList){
  const src = Array.isArray(raw) ? raw : [];
  const savedSet = new Set(Array.isArray(charList) ? charList : []);
  const demoSet = new Set(MUGEN_DEMO_CHARS.map(d => "demo:" + d.id));
  return [0, 1].map(idx => {
    const def = MUGEN_DEFAULT_CAST[idx];
    const row = src[idx] && typeof src[idx] === "object" && !Array.isArray(src[idx]) ? src[idx] : {};
    let id = typeof row.id === "string" ? row.id.slice(0, 64) : def.id;
    if(id && !demoSet.has(id) && !savedSet.has(id)) id = def.id;
    const modeRaw = typeof row.mode === "string" ? row.mode : def.mode;
    const mode = ["auto", "idle", "taunt", "win", "attack"].includes(modeRaw) || /^action:-?\d+$/.test(modeRaw) ? modeRaw : def.mode;
    return {
      id,
      enabled: typeof row.enabled === "boolean" ? row.enabled : def.enabled,
      x: Math.round(clampNum(row.x, -180, 180, def.x)),
      flip: typeof row.flip === "boolean" ? row.flip : def.flip,
      scale: Math.round(clampNum(row.scale, 0.4, 2.5, def.scale) * 20) / 20,
      mode,
      pal: Math.round(clampNum(row.pal, 0, 11, def.pal))
    };
  });
}
const MUGEN_MOTIF_STYLES = ["off", "cps2", "cyber", "broadcast", "custom"];
const rawMgMotif = LS.get("ra_mgmotif");
const rawMgMotifList = plainArr(LS.get("ra_mgmotiflist")).filter(n => typeof n === "string").slice(0, 24);
const rawMgMotifName = typeof LS.get("ra_mgmotifname") === "string" ? LS.get("ra_mgmotifname") : "";
const mgSndCache = new WeakMap();
const mgb = { on:false, name:typeof rawMg === "string" ? rawMg : "", list:plainArr(LS.get("ra_mglist")).filter(n => typeof n === "string").slice(0, 64),
  busy:false, at:0, lib:null, demoId:"", sway:["off","low","normal","high"].includes(rawMgSway) ? rawMgSway : "normal",
  bright:defMgBright, camX:null, frame:["center","fit","ground"].includes(rawMgFrame) ? rawMgFrame : "center",
  voff:defMgVoff, charList:rawMgChars, cast:mugenSanitizeCast(LS.get("ra_mgcast"), rawMgChars), castSeq:0, studioRefresh:null,
  buddies:!!LS.get("ra_mgbuddies"), fx:[null, null], reactAt:[-1e9, -1e9], budAt:0, budCv:null, castLoading:null,
  crt:!!LS.get("ra_mgcrt"), camY:0, superFlashTimer:0, scenePreset:"",
  sfx:LS.get("ra_mgsfx") !== false, sfxAt:[-1e9, -1e9],
  motifStyle:MUGEN_MOTIF_STYLES.includes(rawMgMotif) ? rawMgMotif : "off",
  motifList:rawMgMotifList, motifName:rawMgMotifName, motifData:null, vsIntro:LS.get("ra_mgvs") !== false, studioTab:"stage",
  selectRoster:null, rosterCursor:0, portThumbCache:new Map(),
  fightOn:false, fightPrevWall:false, fightMode:"versus", fightCpu:"sparring", fightRhythm:true, fightShowPad:null,
  fightLabHud:false, fightMovesOpen:false, fightReelOpen:false, fightTwOpen:false, fightBracketOpen:false, fightVoiceOpen:false, fightChatLbOpen:false, fightModeOpen:false, fightMoreOpen:false, fightHintDismissed:false, daybetBusy:false,
  _duckTimer:0, _annTimer:0, _twPanel:null,
  announcer:{
    pack:"motif", customPacks:[], clips:new Map(), captions:true, vol:0.72, speech:false,
    loaded:false, lastCaption:"", lastRole:""
  },
  daybet:{
    bucks:1000, wager:100, pick:-1, phase:"betting", betEndsAt:0, nextMatchAt:0, matchNo:0, settledMatch:0,
    odds:[1.85, 1.95], baseOdds:[1.85, 1.95], records:{}, recordsLoaded:false, archetypes:["rushdown", "parry"], lastPair:"", crowdPot:0,
    tournament:null, ticker:"DAYBET! EXHIBITION LIVE — PLACE YOUR DAYBUCKS!", lastPayout:"",
    chatPool:{ wagers:new Map(), totals:[0, 0], counts:[0, 0], wallets:{}, walletsLoaded:false, lastWinners:[] }
  } };
function mugenSaveCast(){ LS.set("ra_mgcast", mgb.cast); }
function mugenSetSfx(on, quiet){
  mgb.sfx = !!on;
  LS.set("ra_mgsfx", mgb.sfx);
  if(typeof document !== "undefined"){
    const b = $("#mgs_sfx");
    if(b){
      b.textContent = "Fighter SFX: " + (mgb.sfx ? "ON" : "OFF");
      b.classList?.toggle?.("on", mgb.sfx);
    }
  }
  mgb.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash(mgb.sfx ? "Fighter .snd SFX ON" : "Fighter .snd SFX OFF");
  return mgb.sfx;
}
function mgPlayWavBytes(wav, gainVal = 0.55){
  const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
  if(!mgb.sfx || mv <= 0.001 || !(wav instanceof Uint8Array) || wav.length < 16) return false;
  try{
    if(typeof ac !== "object" || !ac){
      if(typeof initAudio === "function") initAudio();
    }
    if(typeof ac !== "object" || !ac || typeof ac.decodeAudioData !== "function" || typeof ac.createBufferSource !== "function") return false;
    if(ac.state === "suspended" && typeof ac.resume === "function") ac.resume().catch(() => {});
    let cached = mgSndCache.get(wav);
    if(!cached || cached.ac !== ac){
      const copy = wav.slice().buffer;
      const p = Promise.resolve(ac.decodeAudioData(copy)).catch(() => null);
      cached = { ac, p };
      mgSndCache.set(wav, cached);
    }
    cached.p.then(audioBuf => {
      if(!audioBuf || !mgb.sfx || typeof ac !== "object" || !ac) return;
      const curMv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
      if(curMv <= 0.001) return;
      const src = ac.createBufferSource();
      src.buffer = audioBuf;
      if(typeof ac.createGain === "function"){
        const gn = ac.createGain();
        gn.gain.value = Math.max(0.001, gainVal * curMv);
        src.connect(gn);
        gn.connect(ac.destination);
      } else {
        src.connect(ac.destination);
      }
      src.start(0);
    }).catch(() => {});
    return true;
  }catch{ return false; }
}
function mugenBgmRestore(){
  if(mgb._duckTimer){ clearTimeout(mgb._duckTimer); mgb._duckTimer = 0; }
  const v = Math.max(0, Math.min(1, (typeof S === "object" && Number.isFinite(Number(S.volume)) ? Number(S.volume) / 100 : 0.7)));
  try{
    if(typeof loc === "object" && loc){
      if(loc.gain?.gain) loc.gain.gain.value = v;
      else if(loc.el && Number.isFinite(loc.el.volume)) loc.el.volume = v;
    }
    if(typeof midiSetVolume === "function") midiSetVolume(v);
  }catch{}
}
function mugenBgmDuck(factor = 0.28, durMs = 420){
  try{
    const f = Math.max(0.1, Math.min(1, Number(factor) || 0.28));
    const v = Math.max(0, Math.min(1, (typeof S === "object" && Number.isFinite(Number(S.volume)) ? Number(S.volume) / 100 : 0.7)));
    const dv = Math.max(0.02, v * f);
    if(typeof loc === "object" && loc && loc.on){
      if(loc.gain?.gain) loc.gain.gain.value = dv;
      else if(loc.el && Number.isFinite(loc.el.volume)) loc.el.volume = dv;
    }
    if(typeof midiSetVolume === "function") midiSetVolume(dv);
    if(mgb._duckTimer) clearTimeout(mgb._duckTimer);
    mgb._duckTimer = setTimeout(mugenBgmRestore, Math.max(120, Math.min(1800, Number(durMs) || 420)));
    return true;
  }catch{ return false; }
}
function mugenPlayCharSfx(slotIdx, roleOrKey, actNo, moveKind){
  if(!mgb.sfx) return false;
  const L = mgb.lib;
  if(!L) return false;
  const slot = slotIdx === 1 ? 1 : 0;
  let pick = null;
  if(typeof roleOrKey === "string" && /^\d+,\s*-?\d+$/.test(roleOrKey)){
    const [g, n] = roleOrKey.split(",").map(v => parseInt(v, 10));
    const wav = L.charSndWav?.(slot, g, n);
    if(wav) pick = { key: g + "," + n, wav };
  }
  if(!pick && (actNo != null || moveKind) && typeof L.charSndForMove === "function"){
    pick = L.charSndForMove(slot, actNo, moveKind, String(roleOrKey || "attack")) || null;
  }
  if(!pick){
    pick = L.charSndForRole?.(slot, String(roleOrKey || "attack")) || null;
  }
  return !!(pick && mgPlayWavBytes(pick.wav, 0.55));
}
const MUGEN_ANN_ROLES = Object.freeze({
  round1:"ROUND 1!", round2:"ROUND 2!", round3:"ROUND 3!", final:"FINAL ROUND!",
  fight:"FIGHT!!", ko:"K.O.!!", dko:"DOUBLE K.O.!!", doubleko:"DOUBLE K.O.!!",
  perfect:"PERFECT!", super:"HYPER FINISH!", parry:"JUST PARRY!",
  upset:"HUGE UPSET!!", win:"WINNER!", champion:"TOURNAMENT CHAMPION!"
});
function mugenAnnouncerInferRole(filename){
  const b = String(filename || "").toLowerCase().replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
  if(!b) return "fight";
  if(/round[\s_-]*1|rd[\s_-]*1|\br1\b/.test(b)) return "round1";
  if(/round[\s_-]*2|rd[\s_-]*2|\br2\b/.test(b)) return "round2";
  if(/round[\s_-]*3|rd[\s_-]*3|\br3\b/.test(b)) return "round3";
  if(/final/.test(b)) return "final";
  if(/double|dko/.test(b)) return "dko";
  if(/perf/.test(b)) return "perfect";
  if(/super|hyper/.test(b)) return "super";
  if(/parry|just/.test(b)) return "parry";
  if(/upset|underdog/.test(b)) return "upset";
  if(/champ/.test(b)) return "champion";
  if(/ko|knock/.test(b)) return "ko";
  if(/win|vict/.test(b)) return "win";
  if(/fight|go|begin|start/.test(b)) return "fight";
  return "fight";
}
function mugenAnnouncerLoad(){
  const a = mgb.announcer;
  if(a.loaded) return a;
  a.loaded = true;
  try{
    if(typeof LS === "object" && LS?.get){
      const pref = LS.get("ra_mgann");
      if(pref && typeof pref === "object" && !Array.isArray(pref)){
        if(typeof pref.pack === "string" && (["motif", "arcade_hype", "retro_fm"].includes(pref.pack) || /^custom:[a-z0-9_-]{1,32}$/.test(pref.pack))) a.pack = pref.pack;
        if(typeof pref.captions === "boolean") a.captions = pref.captions;
        if(typeof pref.speech === "boolean") a.speech = pref.speech;
        if(Number.isFinite(+pref.vol)) a.vol = Math.max(0.1, Math.min(1, +pref.vol));
        if(Array.isArray(pref.customPacks)) a.customPacks = pref.customPacks.filter(x => typeof x === "string" && /^[a-z0-9_-]{1,32}$/.test(x)).slice(0, 8);
      }
    }
  }catch{}
  return a;
}
function mugenAnnouncerSavePref(){
  const a = mgb.announcer;
  try{
    if(typeof LS === "object" && LS?.set){
      LS.set("ra_mgann", {
        pack:a.pack, captions:!!a.captions, speech:!!a.speech, vol:a.vol, customPacks:a.customPacks.slice(0, 8)
      });
    }
  }catch{}
}
function mugenSafePackName(raw){
  const trimmed = String(raw || "").trim().toLowerCase();
  if(!trimmed || ["__proto__", "proto", "constructor", "prototype"].includes(trimmed)) return "";
  const safe = trimmed.replace(/[^a-z0-9_-]/g, "_").replace(/^_+|_+$/g, "").slice(0, 32);
  if(!safe || ["__proto__", "proto", "constructor", "prototype"].includes(safe)) return "";
  return safe;
}
async function mugenAnnouncerRestoreCustom(packName){
  const safe = mugenSafePackName(packName);
  if(!safe || typeof kvDb !== "function") return 0;
  try{
    const rec = await kvDb("get", "mugenannouncer:" + safe);
    if(!rec || !Array.isArray(rec.clips)) return 0;
    mgb.announcer.clips.clear();
    let n = 0;
    for(const item of rec.clips.slice(0, 16)){
      if(!item || typeof item.role !== "string" || !(item.bytes instanceof Uint8Array || ArrayBuffer.isView(item.bytes))) continue;
      const u8 = item.bytes instanceof Uint8Array ? item.bytes : new Uint8Array(item.bytes.buffer, item.bytes.byteOffset, item.bytes.byteLength);
      if(!u8.length || u8.length > 4 * 1024 * 1024) continue;
      mgb.announcer.clips.set(item.role, { name:String(item.name || item.role).slice(0, 48), bytes:u8 });
      n++;
    }
    return n;
  }catch{ return 0; }
}
async function mugenAnnouncerImportFiles(files, roleOverride = "auto", packName = "local"){
  mugenAnnouncerLoad();
  const list = [...(files || [])].filter(Boolean);
  if(!list.length) return { ok:false, error:"no_files", count:0 };
  const rawPack = String(packName == null ? "local" : packName).trim();
  const safePack = rawPack ? mugenSafePackName(rawPack) : "local";
  if(!safePack) return { ok:false, error:"bad_pack_name", count:0 };
  const validRole = Object.hasOwn(MUGEN_ANN_ROLES, String(roleOverride || "").toLowerCase()) ? String(roleOverride).toLowerCase() : "auto";
  const maxClip = 4 * 1024 * 1024, maxTotal = 16 * 1024 * 1024;
  let totalBytes = 0, skipped = 0;
  const parsed = [];
  for(const f of list.slice(0, 24)){
    const rawName = String(f.name || f._rel || "clip.wav");
    if(/\.\.|[\\/]\.\.|[\x00-\x1f\x7f]/.test(rawName)){ skipped++; continue; }
    const baseName = rawName.split(/[\\/]/).pop().slice(0, 64);
    const mimeOk = typeof f.type === "string" && /^audio\//i.test(f.type);
    const extOk = /\.(wav|mp3|ogg|opus|m4a|flac|aac|webm)$/i.test(baseName);
    if(!mimeOk && !extOk && !(f instanceof Uint8Array)){ skipped++; continue; }
    let bytes = null;
    if(f instanceof Uint8Array) bytes = f;
    else if(f.bytes instanceof Uint8Array) bytes = f.bytes;
    else if(typeof f.arrayBuffer === "function"){
      const buf = await f.arrayBuffer();
      bytes = new Uint8Array(buf);
    }
    if(!bytes || bytes.length < 16 || bytes.length > maxClip || (totalBytes + bytes.length) > maxTotal){ skipped++; continue; }
    if(parsed.length >= 16){ skipped++; continue; }
    totalBytes += bytes.length;
    const role = validRole !== "auto" ? validRole : mugenAnnouncerInferRole(baseName);
    parsed.push({ role, name:baseName, bytes });
  }
  if(!parsed.length) return { ok:false, error:"no_valid_audio", count:0, skipped };
  const a = mgb.announcer;
  if(a.pack !== "custom:" + safePack) a.clips.clear();
  for(const p of parsed) a.clips.set(p.role, { name:p.name, bytes:p.bytes });
  const storedClips = [...a.clips.entries()].slice(0, 16).map(([role, c]) => ({ role, name:c.name, bytes:c.bytes }));
  try{
    if(typeof kvDb === "function") await kvDb("put", "mugenannouncer:" + safePack, { id:safePack, clips:storedClips });
  }catch{}
  if(!a.customPacks.includes(safePack)) a.customPacks = [safePack, ...a.customPacks].slice(0, 8);
  a.pack = "custom:" + safePack;
  mugenAnnouncerSavePref();
  mgFightCtrl.hudKey = "";
  mgb.studioRefresh?.();
  if(mgb.fightOn) mugenFightSyncHud();
  return { ok:true, pack:a.pack, count:a.clips.size, imported:parsed.length, skipped };
}
async function mugenAnnouncerSetPack(packId){
  mugenAnnouncerLoad();
  const p = String(packId || "motif").trim();
  const a = mgb.announcer;
  if(["motif", "arcade_hype", "retro_fm"].includes(p)){
    a.pack = p;
  } else if(/^custom:[a-z0-9_-]{1,32}$/.test(p)){
    const nm = mugenSafePackName(p.slice(7));
    if(nm){
      if(!a.clips.size) await mugenAnnouncerRestoreCustom(nm);
      a.pack = "custom:" + nm;
    }
  } else {
    a.pack = "motif";
  }
  mugenAnnouncerSavePref();
  mgFightCtrl.hudKey = "";
  mgb.studioRefresh?.();
  if(mgb.fightOn) mugenFightSyncHud();
  return a.pack;
}
async function mugenAnnouncerClearCustom(){
  mugenAnnouncerLoad();
  const a = mgb.announcer;
  const old = [...a.customPacks];
  a.clips.clear();
  a.customPacks = [];
  if(a.pack.startsWith("custom:")) a.pack = "motif";
  mugenAnnouncerSavePref();
  try{
    if(typeof kvDb === "function"){
      for(const nm of old) await kvDb("del", "mugenannouncer:" + nm);
    }
  }catch{}
  mgFightCtrl.hudKey = "";
  mgb.studioRefresh?.();
  if(mgb.fightOn) mugenFightSyncHud();
  return true;
}
function mugenClearAnnouncerOverlay(){
  if(mgb._annTimer){ clearTimeout(mgb._annTimer); mgb._annTimer = 0; }
  if(typeof document !== "undefined"){
    try{ document.getElementById("mgf_ann_banner")?.remove?.(); }catch{}
  }
}
function mugenShowAnnouncerOverlay(role, packLabel, customText){
  const a = mugenAnnouncerLoad();
  const rk = String(role || "").toLowerCase();
  const text = String(customText || (Object.hasOwn(MUGEN_ANN_ROLES, rk) ? MUGEN_ANN_ROLES[rk] : rk.toUpperCase())).trim();
  if(!text) return false;
  a.lastRole = rk;
  a.lastCaption = `[${packLabel || "ANNOUNCER"}] ${text}`;
  if(!a.captions || typeof document === "undefined") return false;
  try{
    let el = document.getElementById("mgf_ann_banner");
    if(!el && document.body && typeof document.createElement === "function"){
      el = document.createElement("div");
      el.id = "mgf_ann_banner";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    if(!el) return false;
    el.textContent = a.lastCaption;
    el.hidden = false;
    if(mgb._annTimer) clearTimeout(mgb._annTimer);
    mgb._annTimer = setTimeout(() => {
      mgb._annTimer = 0;
      const cur = typeof document !== "undefined" ? document.getElementById("mgf_ann_banner") : null;
      if(cur) cur.hidden = true;
    }, 1850);
    return true;
  }catch{ return false; }
}
function mugenFightSynthAnnouncer(role, packStyle){
  if(!mgb.sfx) return false;
  try{
    if(typeof ac !== "object" || !ac) return false;
    if(ac.state === "suspended" && typeof ac.resume === "function") ac.resume().catch(() => {});
    if(typeof ac.createOscillator !== "function" || typeof ac.createGain !== "function") return false;
    const t0 = ac.currentTime + 0.005;
    const retro = packStyle === "retro_fm";
    const r = String(role || "fight").toLowerCase();
    const seq = r === "ko" || r === "dko"
      ? (retro ? [[523, 0, .09], [392, .08, .12], [262, .18, .24]] : [[440, 0, .08], [330, .07, .12], [220, .16, .28]])
      : r === "upset" || r === "champion"
      ? [[440, 0, .07], [554, .06, .08], [659, .13, .1], [880, .21, .22]]
      : r === "fight"
      ? (retro ? [[587, 0, .07], [880, .06, .16]] : [[392, 0, .06], [659, .05, .09], [988, .12, .16]])
      : [[330, 0, .06], [440, .06, .08], [523, .13, .14]];
    for(const [freq, off, dur] of seq){
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = retro ? "square" : "sawtooth";
      o.frequency.setValueAtTime(freq, t0 + off);
      o.frequency.exponentialRampToValueAtTime(Math.max(80, freq * (r === "ko" ? 0.72 : 1.06)), t0 + off + dur);
      g.gain.setValueAtTime(retro ? 0.08 : 0.11, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + off + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0 + off); o.stop(t0 + off + dur + 0.01);
    }
    return true;
  }catch{ return false; }
}
function mugenPlayMotifSfx(role){
  const a = mugenAnnouncerLoad();
  const r = String(role || "").toLowerCase();
  const uiOnly = ["cursor", "confirm", "cancel", "select"].includes(r);
  if(!uiOnly && a.pack.startsWith("custom:")){
    const clip = a.clips.get(r) || (r === "win" ? a.clips.get("champion") : null);
    mugenShowAnnouncerOverlay(r, a.pack.slice(7).toUpperCase());
    if(clip && clip.bytes && mgPlayWavBytes(clip.bytes, a.vol)) return true;
  }
  if(!uiOnly && (a.pack === "arcade_hype" || a.pack === "retro_fm")){
    const tag = a.pack === "retro_fm" ? "RETRO FM" : "ARCADE HYPE";
    mugenShowAnnouncerOverlay(r, tag);
    if(a.speech && mgb.sfx && typeof window !== "undefined" && typeof SpeechSynthesisUtterance === "function" && window.speechSynthesis?.speak){
      try{
        const utt = new SpeechSynthesisUtterance(MUGEN_ANN_ROLES[r] || r);
        utt.rate = a.pack === "arcade_hype" ? 1.18 : 1.0;
        utt.volume = Math.max(0.1, Math.min(1, a.vol));
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utt);
      }catch{}
    }
    return mugenFightSynthAnnouncer(r, a.pack);
  }
  if(!uiOnly && Object.hasOwn(MUGEN_ANN_ROLES, r) && mgb.fightOn){
    mugenShowAnnouncerOverlay(r, mgb.motifName || "ANNOUNCER");
  }
  if(!mgb.sfx) return false;
  const pick = mgb.lib?.motifSndForRole?.(role);
  if(pick && mgPlayWavBytes(pick.wav, 0.62)) return true;
  if(uiOnly) return mugenFightSynthSfx(role);
  return false;
}
function mugenAnnouncerTest(role = "fight"){
  mugenAnnouncerLoad();
  const r = String(role || "fight").toLowerCase();
  const a = mgb.announcer;
  if(a.pack.startsWith("custom:")){
    const clip = a.clips.get(r);
    mugenShowAnnouncerOverlay(r, a.pack.slice(7).toUpperCase());
    if(clip && clip.bytes) mgPlayWavBytes(clip.bytes, a.vol);
    else mugenFightSynthAnnouncer(r, "arcade_hype");
    return a.lastCaption;
  }
  if(a.pack === "arcade_hype" || a.pack === "retro_fm"){
    return mugenPlayMotifSfx(r) || a.lastCaption;
  }
  const pick = mgb.lib?.motifSndForRole?.(r);
  mugenShowAnnouncerOverlay(r, mgb.motifName || "MOTIF");
  if(pick) mgPlayWavBytes(pick.wav, 0.62);
  else mugenFightSynthAnnouncer(r, "arcade_hype");
  return a.lastCaption;
}
async function mugenUseMotif(name, opts){
  if(!name) return null;
  const rec = await kvDb("get", "mugenmotif:" + name);
  if(!rec || !Array.isArray(rec.files) || !rec.files.length){
    if(!opts?.quiet && typeof flash === "function") flash("Motif not found: " + name);
    return null;
  }
  if(!mgb.lib){ await loadScript("vendor/stepgen-mugen.js"); mgb.lib = window.DayMugen; }
  const L = mgb.lib;
  if(!L || typeof L.parseMotif !== "function"){
    if(!opts?.quiet && typeof flash === "function") flash("Motif parser unavailable");
    return null;
  }
  const parsed = await L.parseMotif({ name, def:rec.def || null, files:rec.files });
  if(!parsed || !parsed.ok){
    if(!opts?.quiet && typeof flash === "function") flash("Motif not loaded: " + ((parsed?.warnings || []).slice(-1)[0] || "invalid motif"));
    return null;
  }
  mgb.motifName = name;
  mgb.motifData = parsed;
  mgb.motifStyle = "custom";
  LS.set("ra_mgmotifname", name);
  LS.set("ra_mgmotif", "custom");
  L.setMotifData?.(parsed);
  L.setMotifStyle?.("custom");
  mgb.at = -1e9;
  if(mgb.on && typeof performance !== "undefined") mugenTick(performance.now());
  mgb.studioRefresh?.();
  if(!opts?.quiet && typeof flash === "function") flash("Motif: " + (parsed.name || name));
  return parsed;
}
async function mugenSetMotifStyle(style, quiet){
  const s = MUGEN_MOTIF_STYLES.includes(style) ? style : "off";
  mgb.motifStyle = s;
  LS.set("ra_mgmotif", s);
  if(s === "custom" && mgb.motifName && !mgb.motifData){
    const loaded = await mugenUseMotif(mgb.motifName, { quiet:true });
    if(!loaded){ mgb.motifStyle = "off"; LS.set("ra_mgmotif", "off"); }
  }
  mgb.lib?.setMotifStyle?.(mgb.motifStyle);
  if(mgb.motifStyle === "custom" && mgb.motifData) mgb.lib?.setMotifData?.(mgb.motifData);
  mgb.at = -1e9;
  if(mgb.on && mgb.lib && typeof performance !== "undefined") mugenTick(performance.now());
  mgb.studioRefresh?.();
  if(!quiet && typeof flash === "function"){
    const labels = { off:"Clean Stage", cps2:"CPS2 Classic HUD", cyber:"Neo Cyber HUD", broadcast:"Broadcast HUD", custom:"Custom Motif HUD" };
    flash("Fight HUD: " + (labels[mgb.motifStyle] || mgb.motifStyle));
  }
  return mgb.motifStyle;
}
async function mugenMotifDelete(name){
  if(!name) return;
  await kvDb("del", "mugenmotif:" + name);
  mgb.motifList = mgb.motifList.filter(x => x !== name);
  LS.set("ra_mgmotiflist", mgb.motifList);
  if(mgb.motifName === name){
    mgb.motifName = "";
    mgb.motifData = null;
    LS.set("ra_mgmotifname", "");
    if(mgb.motifStyle === "custom"){
      mgb.motifStyle = "off";
      LS.set("ra_mgmotif", "off");
      mgb.lib?.setMotifData?.(null);
      mgb.lib?.setMotifStyle?.("off");
    }
  }
  mgb.at = -1e9;
  if(mgb.on && mgb.lib && typeof performance !== "undefined") mugenTick(performance.now());
  mgb.studioRefresh?.();
  if(typeof flash === "function") flash("Removed motif: " + name);
}
function mugenSetCrt(on, quiet){
  mgb.crt = !!on;
  LS.set("ra_mgcrt", mgb.crt);
  if(typeof document !== "undefined"){
    document.body?.classList?.toggle?.("mg-crt", mgb.crt);
    const pv = $("#mgs_prev");
    if(pv){
      pv.classList?.toggle?.("mg-crt", mgb.crt);
      pv.parentElement?.classList?.toggle?.("mg-crt", mgb.crt);
    }
    const crtBtn = $("#mgs_crt");
    if(crtBtn){
      crtBtn.classList?.toggle?.("on", mgb.crt);
      crtBtn.textContent = mgb.crt ? "CRT Scanlines: ON" : "CRT Scanlines";
    }
  }
  if(!quiet && typeof flash === "function") flash(mgb.crt ? "CRT Scanlines ON" : "CRT Scanlines OFF");
  return mgb.crt;
}
function mugenClearSuperFlash(){
  if(mgb.superFlashTimer){ clearTimeout(mgb.superFlashTimer); mgb.superFlashTimer = 0; }
  if(typeof document !== "undefined"){
    $("#wall")?.classList?.remove?.("mgs_superflash");
    $("#mgs_prev")?.classList?.remove?.("mgs_superflash");
  }
}
async function mugenApplyScenePreset(id){
  mugenClearSuperFlash();
  const hasActiveStage = !!(mgb.on && (!mgb.lib?.state || mgb.lib.state()?.stage?.ok));
  if(!hasActiveStage){
    await mugenUseDemo("neon_rooftop");
  }
  mgb.scenePreset = String(id || "");
  if(id === "arcade_vs"){
    mgb.frame = "center"; mgb.voff = 0; mgb.sway = "normal"; mgb.bright = 0.95; mgb.camX = null; mgb.camY = 0;
    LS.set("ra_mgframe", mgb.frame); LS.set("ra_mgvoff", mgb.voff); LS.set("ra_mgsway", mgb.sway); LS.set("ra_mgbright", mgb.bright);
    mugenSetCrt(false, true);
    mgb.lib?.setGuides?.({ on:false });
    mgb.cast[0] = Object.assign({}, mgb.cast[0] || MUGEN_DEFAULT_CAST[0], { enabled:true, x:-64, flip:false, mode:"auto" });
    mgb.cast[1] = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1], { enabled:true, x:64, flip:true, mode:"auto" });
    mugenSaveCast();
    for(const idx of [0, 1]){
      mgb.lib?.setCharSlot?.(idx, {
        enabled:mgb.cast[idx].enabled, x:mgb.cast[idx].x, flip:mgb.cast[idx].flip,
        scale:mgb.cast[idx].scale, mode:mgb.cast[idx].mode, palIdx:mgb.cast[idx].pal
      });
    }
    mugenApplyPrefs();
    if(mgb.vsIntro) mgb.lib?.triggerVsSplash?.();
    mugenReact("clash", { ensure:true, force:true, label:"FIGHT!" });
  } else if(id === "crt_cab"){
    mgb.frame = "fit"; mgb.voff = 0; mgb.sway = "low"; mgb.bright = 0.95; mgb.camX = null; mgb.camY = 0;
    LS.set("ra_mgframe", mgb.frame); LS.set("ra_mgvoff", mgb.voff); LS.set("ra_mgsway", mgb.sway); LS.set("ra_mgbright", mgb.bright);
    mugenSetCrt(true, true);
    mgb.lib?.setGuides?.({ on:false });
    mugenApplyPrefs();
    mugenReact("taunt", { slot:"both", ensure:true, force:true, label:"INSERT COIN!" });
  } else if(id === "music_video"){
    mgb.frame = "ground"; mgb.voff = 0; mgb.sway = "high"; mgb.bright = 0.88; mgb.camX = null; mgb.camY = 0;
    LS.set("ra_mgframe", mgb.frame); LS.set("ra_mgvoff", mgb.voff); LS.set("ra_mgsway", mgb.sway); LS.set("ra_mgbright", mgb.bright);
    mugenSetCrt(false, true);
    mgb.lib?.setGuides?.({ on:false });
    mugenApplyPrefs();
    mugenReact("hype", { ensure:true, force:true, label:"SHOWTIME!" });
  } else if(id === "architect"){
    mgb.sway = "off"; mgb.camX = 0; mgb.camY = 0; mgb.studioTab = "architect";
    LS.set("ra_mgsway", mgb.sway);
    mugenSetCrt(false, true);
    mgb.lib?.setGuides?.({ on:true, floor:true, rails:true, axis:true, art:true, layer:true });
    mugenApplyPrefs();
    if(typeof flash === "function") flash("Stage Architect: guides ON · auto-sway OFF");
  }
  mgb.studioRefresh?.();
  return id;
}
function mugenApplyPrefs(){
  if(mgb.lib){
    mgb.lib.setFrame?.(mgb.frame);
    mgb.lib.setVoff?.(mgb.voff);
    mgb.lib.setSway?.(mgb.sway);
    mgb.lib.setCamY?.(mgb.camY || 0);
    mgb.lib.cam?.(mgb.camX, mgb.camX == null ? null : (mgb.camY || 0));
    mgb.lib.setMotifStyle?.(mgb.motifStyle || "off");
    mgb.lib.setVsSplashEnabled?.(mgb.vsIntro);
    if(mgb.motifStyle === "custom" && mgb.motifData) mgb.lib.setMotifData?.(mgb.motifData);
  }
  if(typeof document !== "undefined" && document.body && mgb.on){
    document.body.classList?.toggle?.("mg-crt", !!mgb.crt);
  }
  const c = $("#mgcv");
  if(c) c.style.filter = "brightness(" + mgb.bright.toFixed(2) + ")";
  mgb.at = -1e9;
  if(mgb.on && mgb.lib && typeof performance !== "undefined") mugenTick(performance.now());
}
addEventListener("resize", () => { if(mgb.on) mgb.at = -1e9; });
function mugenBuildSffV2(paletteRgba, sprites){
  const palList = (Array.isArray(paletteRgba) ? paletteRgba : [paletteRgba]).filter(p => p instanceof Uint8Array);
  const pals = palList.length ? palList : [new Uint8Array(1024)];
  const sprCount = sprites.length, palCount = pals.length, sprOff = 512, palOff = sprOff + 28 * sprCount, lofs = palOff + 16 * palCount;
  let ldataLen = palCount * 1024;
  for(const sp of sprites) ldataLen += sp.w * sp.h;
  const tofs = lofs + ldataLen;
  const out = new Uint8Array(tofs), dv = new DataView(out.buffer);
  const sig = "ElecbyteSpr";
  for(let i = 0; i < sig.length; i++) out[i] = sig.charCodeAt(i);
  out[12] = 0; out[13] = 1; out[14] = 0; out[15] = 2;   /* ver 2.010 */
  dv.setUint32(36, sprOff, true); dv.setUint32(40, sprCount, true);
  dv.setUint32(44, palOff, true); dv.setUint32(48, palCount, true);
  dv.setUint32(52, lofs, true); dv.setUint32(56, ldataLen, true);
  dv.setUint32(60, tofs, true); dv.setUint32(64, 0, true);
  for(let p = 0; p < palCount; p++){
    const po = palOff + 16 * p;
    dv.setUint16(po, 1, true); dv.setUint16(po + 2, p + 1, true);
    dv.setUint16(po + 4, 256, true); dv.setUint16(po + 6, 0, true);
    dv.setUint32(po + 8, p * 1024, true); dv.setUint32(po + 12, 1024, true);
    out.set(pals[p].subarray(0, 1024), lofs + p * 1024);
  }
  let pixOff = palCount * 1024;
  for(let k = 0; k < sprCount; k++){
    const sp = sprites[k], o = sprOff + 28 * k, plen = sp.w * sp.h;
    dv.setUint16(o, sp.g, true); dv.setUint16(o + 2, sp.n, true);
    dv.setUint16(o + 4, sp.w, true); dv.setUint16(o + 6, sp.h, true);
    dv.setInt16(o + 8, sp.ax, true); dv.setInt16(o + 10, sp.ay, true);
    dv.setUint16(o + 12, 0, true);
    out[o + 14] = 0; out[o + 15] = 8;   /* raw 8-bit indexed pixels */
    dv.setUint32(o + 16, pixOff, true); dv.setUint32(o + 20, plen, true);
    dv.setUint16(o + 24, sp.pal || 0, true); dv.setUint16(o + 26, 0, true);
    out.set(sp.pixels.subarray(0, plen), lofs + pixOff);
    pixOff += plen;
  }
  return out;
}
function mugenDemoChar(id){
  const isBreaker = id === "beat_breaker";
  const cid = isBreaker ? "beat_breaker" : "synth_striker";
  const cname = isBreaker ? "Nova-808 (Beat Breaker)" : "Kairo-95 (Synth Striker)";
  const mkPal = cols => {
    const pal = new Uint8Array(1024);
    pal[3] = 255;
    for(const [idx, r, g, b] of cols){
      const q = idx * 4;
      pal[q] = r; pal[q + 1] = g; pal[q + 2] = b; pal[q + 3] = 255;
    }
    return pal;
  };
  const pal1 = isBreaker
    ? mkPal([[1,10,12,24],[2,232,182,148],[3,190,136,104],[4,40,26,64],[5,96,54,142],[6,255,68,184],[7,255,152,226],[8,164,28,112],[9,64,242,255],[10,255,220,96],[11,34,42,84],[12,22,26,56],[13,240,248,255],[14,96,250,255],[15,255,232,120]])
    : mkPal([[1,10,12,24],[2,240,192,156],[3,196,144,110],[4,22,28,58],[5,56,74,140],[6,38,148,244],[7,120,218,255],[8,20,86,168],[9,56,248,255],[10,255,94,196],[11,26,30,52],[12,16,18,34],[13,246,248,255],[14,88,252,255],[15,255,236,112]]);
  const pal2 = isBreaker
    ? mkPal([[1,10,12,24],[2,232,182,148],[3,190,136,104],[4,24,42,58],[5,48,96,132],[6,255,174,40],[7,255,224,116],[8,176,94,14],[9,112,255,168],[10,255,78,154],[11,28,32,48],[12,18,20,32],[13,255,244,210],[14,132,255,196],[15,255,248,140]])
    : mkPal([[1,10,12,24],[2,240,192,156],[3,196,144,110],[4,46,16,32],[5,110,36,74],[6,226,44,82],[7,255,124,146],[8,140,20,46],[9,255,216,74],[10,80,248,255],[11,24,22,34],[12,14,12,22],[13,255,242,220],[14,255,226,96],[15,255,120,210]]);
  const W = 48, H = 72;
  const paintPose = (pose, fr) => {
    const px = new Uint8Array(W * H);
    const pt = (x, y, c) => { x = Math.round(x); y = Math.round(y); if(x >= 0 && x < W && y >= 0 && y < H) px[y * W + x] = c; };
    const box = (x, y, w, h, c, ol) => {
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
      if(ol) for(let j = y - 1; j <= y + h; j++) for(let i = x - 1; i <= x + w; i++) if(j === y - 1 || j === y + h || i === x - 1 || i === x + w) pt(i, j, 1);
      for(let j = y; j < y + h; j++) for(let i = x; i < x + w; i++) pt(i, j, c);
    };
    const isLow = pose === "crouch" || pose === "guard" || pose === "crouchAtk";
    const squat = isLow ? 13 : pose === "ko" ? 26 : 0;
    const bob = pose === "idle" ? [0, 1, 2, 1][fr] : pose === "taunt" ? [0, -1, 0, -1][fr] : pose === "win" ? [-1, -2, -1, -2][fr] : pose === "hit" ? -2 : 0;
    const lean = pose === "attack" || pose === "heavy" || pose === "special" ? [2, 6][Math.min(1, fr)] : pose === "hit" ? -6 : pose === "ko" ? -10 : 0;
    const cx = 23 + lean, headY = Math.min(44, 12 + bob + squat), torsoY = Math.min(52, 26 + bob + squat), hipY = Math.min(60, 44 + bob + Math.round(squat * 0.55));
    /* boots & legs anchored cleanly down to y=70 (ay=70) */
    if((pose === "attack" || pose === "airAtk") && isBreaker){
      box(cx - 8, hipY, 7, 18 - bob, 11, true); box(cx - 10, 62, 9, 8, 13, true);
      const kickExt = fr % 2 ? 15 : 9;
      box(cx + 1, hipY, 6 + kickExt, 6, 11, true);
      box(cx + 4 + kickExt, hipY - 1, 7, 7, 13, true);
      pt(cx + 11 + kickExt, hipY + 2, 15);
    } else if(pose === "crouchAtk"){
      box(cx - 10, 56, 12, 7, 11, true);
      box(cx + 2, 60, 17, 6, 13, true);
      pt(cx + 18, 62, 14);
    } else {
      const stride = pose === "walk" ? (fr % 2 ? 5 : -2) : pose === "jump" ? 3 : pose === "attack" || pose === "heavy" ? 3 : 1;
      const legH = Math.max(4, 62 - hipY);
      box(cx - 8 - stride, hipY, 6, legH, 11, true);
      box(cx + 1 + stride, hipY, 6, legH, 12, true);
      box(cx - 10 - stride, 62, 8, 8, 13, true);
      box(cx + 1 + stride, 62, 8, 8, 13, true);
      box(cx - 7, hipY - 1, 14, 4, 8, true);
      pt(cx, hipY + 1, 10);
    }
    /* torso + jacket highlight + core neon stripe */
    box(cx - 8, torsoY, 16, Math.max(8, 18 - Math.round(squat * 0.45)), 6, true);
    box(cx - 6, torsoY + 1, 5, Math.max(6, 14 - Math.round(squat * 0.4)), 7, false);
    box(cx + 3, torsoY + 1, 5, Math.max(6, 14 - Math.round(squat * 0.4)), 8, false);
    box(cx - 2, torsoY + 3, 4, Math.max(4, 10 - Math.round(squat * 0.4)), fr % 2 ? 9 : 10, false);
    /* head, hair/headphones & glowing visor */
    box(cx - 6, headY, 12, 13, 2, true);
    box(cx - 6, headY + 9, 12, 4, 3, false);
    box(cx - 7, headY - 3, 14, 5, 4, true);
    box(cx - 5, headY - 4, 9, 2, 5, false);
    if(isBreaker){
      box(cx - 8, headY + 2, 3, 8, fr % 2 ? 9 : 10, true);
      box(cx + 5, headY + 2, 3, 8, fr % 2 ? 10 : 9, true);
      box(cx - 1, headY + 4, 6, 3, 14, false);
    } else {
      box(cx - 2, headY + 4, 8, 3, fr % 2 ? 14 : 9, true);
      pt(cx + 4, headY + 5, 15);
    }
    /* arms & dynamic action FX */
    if(pose === "guard"){
      box(cx + 2, torsoY - 3, 7, 16, 13, true);
      box(cx + 9, torsoY - 4, 3, 18, 14, false);
    } else if(pose === "win"){
      box(cx - 12, torsoY - 10 + (fr % 2), 4, 14, 7, true);
      box(cx + 8, torsoY - 10 + (fr % 2), 4, 14, 7, true);
      box(cx + 8, torsoY - 14 + (fr % 2), 6, 5, 9, true);
    } else if(pose === "taunt"){
      box(cx - 12, torsoY + 3, 4, 11, 8, true);
      box(cx + 8, torsoY - 4, 4, 11, 7, true);
      box(cx + 8, torsoY - 7, 5, 4, 14, true);
    } else if(pose === "attack" || pose === "heavy" || pose === "special" || pose === "airAtk"){
      box(cx - 12, torsoY + 2, 4, 10, 8, true);
      const reach = pose === "special" ? 20 : pose === "heavy" ? 18 : 13;
      box(cx + 6, torsoY + 1, reach, 5, 7, true);
      box(cx + 4 + reach, torsoY, 7, 8, 14, true);
      if(pose === "special") box(cx + 8 + reach, torsoY - 2, 6, 12, 15, false);
    } else {
      const armShift = pose === "idle" ? [0, 1, 0, -1][fr] : 0;
      box(cx - 12, torsoY + 2 + armShift, 4, 11, 6, true);
      box(cx + 8, torsoY + 1 - armShift, 4, 11, 7, true);
    }
    return px;
  };
  const specs = [
    ["idle", 0, 4], ["crouch", 11, 1], ["walk", 20, 2], ["jump", 41, 1], ["guard", 130, 1],
    ["win", 180, 2], ["taunt", 195, 2], ["attack", 200, 2], ["heavy", 210, 2],
    ["crouchAtk", 400, 2], ["airAtk", 600, 2], ["special", 1000, 2], ["hit", 5000, 1], ["ko", 5050, 1]
  ];
  const sprites = [];
  for(const [pose, g, cnt] of specs){
    for(let f = 0; f < cnt; f++) sprites.push({ g, n:f, w:W, h:H, ax:24, ay:70, pal:0, pixels:paintPose(pose, f) });
  }
  const PW = 25, PH = 25;
  const paintPortrait = () => {
    const px = new Uint8Array(PW * PH);
    const pt = (x, y, c) => { x = Math.round(x); y = Math.round(y); if(x >= 0 && x < PW && y >= 0 && y < PH) px[y * PW + x] = c; };
    const rect = (x, y, w, h, c) => { for(let j = y; j < y + h; j++) for(let i = x; i < x + w; i++) pt(i, j, c); };
    rect(0, 0, PW, PH, 12);
    rect(1, 1, PW - 2, PH - 2, 11);
    for(let y = 2; y < PH - 2; y++) for(let x = 2; x < PW - 2; x++) if(((x + y) % 5) === 0) pt(x, y, 8);
    rect(0, 0, PW, 1, 1); rect(0, PH - 1, PW, 1, 1); rect(0, 0, 1, PH, 1); rect(PW - 1, 0, 1, PH, 1);
    pt(1, 1, 9); pt(2, 1, 9); pt(1, 2, 9);
    pt(PW - 2, 1, 10); pt(PW - 3, 1, 10); pt(PW - 2, 2, 10);
    rect(4, 18, 17, 6, 6); rect(5, 19, 5, 5, 7); rect(15, 19, 5, 5, 8);
    rect(10, 18, 5, 6, 9); rect(11, 19, 3, 5, 14);
    rect(10, 15, 5, 4, 3);
    rect(7, 6, 11, 10, 2);
    rect(7, 13, 11, 3, 3);
    rect(6, 3, 13, 4, 4);
    rect(7, 2, 10, 2, 5);
    rect(6, 6, 2, 4, 4); rect(17, 6, 2, 4, 4);
    if(isBreaker){
      rect(4, 7, 3, 7, 1); rect(5, 8, 2, 5, 10); rect(5, 9, 1, 3, 14);
      rect(18, 7, 3, 7, 1); rect(18, 8, 2, 5, 9); rect(19, 9, 1, 3, 14);
      rect(6, 2, 13, 2, 6);
      rect(8, 9, 9, 3, 1); rect(9, 10, 7, 1, 14); pt(14, 10, 15);
      rect(10, 14, 5, 1, 13);
    } else {
      pt(8, 1, 5); pt(11, 1, 5); pt(15, 1, 4);
      rect(8, 9, 10, 3, 1); rect(9, 10, 8, 1, 9); rect(11, 10, 5, 1, 14); pt(15, 10, 15);
      rect(10, 14, 5, 1, 1);
    }
    return px;
  };
  sprites.push({ g:9000, n:0, w:PW, h:PH, ax:0, ay:0, pal:0, pixels:paintPortrait() });
  const defFile = cid + ".def", airFile = cid + ".air", sffFile = cid + ".sff";
  const defText = [
    "[Info]", `name = "${cname}"`, `displayname = "${cname}"`, 'author = "DayAmp Procedural SFF v2"',
    'mugenversion = 1.0', "localcoord = 320, 240", "pal.defaults = 1, 2", "",
    "[Files]", `sprite = ${sffFile}`, `anim = ${airFile}`, "pal1 = default", "pal2 = alt"
  ].join("\n");
  const airText = [
    "; DayAmp procedural character animations (data-only Stage 1 & 2)",
    "[Begin Action 0]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0",
    "0,0, 0,0, 10", "0,1, 0,0, 10", "0,2, 0,0, 10", "0,3, 0,0, 10", "",
    "[Begin Action 11]", "Clsn2Default: 1", "Clsn2[0] = -15, -48, 15, 0", "11,0, 0,0, 8", "",
    "[Begin Action 20]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0", "20,0, 0,0, 6", "20,1, 0,0, 6", "",
    "[Begin Action 21]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0", "20,1, 0,0, 6", "20,0, 0,0, 6", "",
    "[Begin Action 41]", "Clsn2Default: 1", "Clsn2[0] = -13, -64, 13, 0", "41,0, 0,0, 8", "",
    "[Begin Action 130]", "Clsn2Default: 1", "Clsn2[0] = -15, -52, 15, 0", "130,0, 0,0, 8", "",
    "[Begin Action 195]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0",
    "195,0, 0,0, 7", "195,1, 0,0, 8", "",
    "[Begin Action 180]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0",
    "180,0, 0,0, 8", "180,1, 0,0, 8", "",
    "[Begin Action 200]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0",
    "200,0, 3,0, 4", "Clsn1: 1", "Clsn1[0] = 6, -54, 48, -16", "200,1, 8,0, 7", "200,0, 3,0, 5", "",
    "[Begin Action 210]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0",
    "210,0, 3,0, 5", "Clsn1: 1", "Clsn1[0] = 6, -56, 56, -14", "210,1, 10,0, 9", "210,0, 4,0, 6", "",
    "[Begin Action 400]", "Clsn2Default: 1", "Clsn2[0] = -15, -48, 15, 0",
    "400,0, 2,0, 4", "Clsn1: 1", "Clsn1[0] = 6, -24, 52, 0", "400,1, 7,0, 7", "400,0, 2,0, 5", "",
    "[Begin Action 600]", "Clsn2Default: 1", "Clsn2[0] = -14, -62, 14, 0",
    "600,0, 2,0, 4", "Clsn1: 1", "Clsn1[0] = 6, -42, 48, -6", "600,1, 6,0, 9", "",
    "[Begin Action 1000]", "Clsn2Default: 1", "Clsn2[0] = -14, -66, 14, 0",
    "1000,0, 4,0, 5", "Clsn1: 1", "Clsn1[0] = 6, -60, 62, -10", "1000,1, 12,0, 10", "1000,0, 5,0, 7", "",
    "[Begin Action 5000]", "Clsn2Default: 1", "Clsn2[0] = -14, -64, 14, 0", "5000,0, -4,0, 8", "",
    "[Begin Action 5050]", "Clsn2Default: 1", "Clsn2[0] = -16, -28, 16, 0", "5050,0, -6,0, 14"
  ].join("\n");
  const cnsText = isBreaker
    ? "[Data]\nlife = 1120\nattack = 112\ndefence = 105\npower = 3000\n[Size]\nxscale = 1\nyscale = 1\nground.back = 16\nground.front = 16\n[Velocity]\nwalk.fwd = 2.4\nwalk.back = -2.0\nrun.fwd = 4.2, 0\nrun.back = -4.0, -3.2\njump.neu = 0, -8.4\njump.fwd = 2.4\njump.back = -2.3\n[Movement]\nyaccel = 0.52\nairjump.num = 0\n"
    : "[Data]\nlife = 980\nattack = 100\ndefence = 98\npower = 3000\n[Size]\nxscale = 1\nyscale = 1\nground.back = 14\nground.front = 15\n[Velocity]\nwalk.fwd = 3.1\nwalk.back = -2.6\nrun.fwd = 5.4, 0\nrun.back = -4.8, -3.5\njump.neu = 0, -9.0\njump.fwd = 2.9\njump.back = -2.7\n[Movement]\nyaccel = 0.50\nairjump.num = 1\n";
  const cmdText = isBreaker
    ? '[Defaults]\ncommand.time = 15\ncommand.buffer.time = 1\n[Command]\nname = "808 Overdrive"\ncommand = ~D, DF, F, D, DF, F, x\ntime = 24\n[Command]\nname = "Bass Cannon"\ncommand = ~D, DF, F, x\n[Command]\nname = "Sub Slam"\ncommand = ~D, DB, B, a\n[Command]\nname = "Dash"\ncommand = F, F\n'
    : '[Defaults]\ncommand.time = 15\ncommand.buffer.time = 1\n[Command]\nname = "Overdrive Rush"\ncommand = ~D, DF, F, D, DF, F, x\ntime = 24\n[Command]\nname = "Synth Palm"\ncommand = ~D, DF, F, x\n[Command]\nname = "Neon Upper"\ncommand = ~F, D, DF, x\n[Command]\nname = "Dash"\ncommand = F, F\n';
  return { id:cid, name:cname, defName:defFile, airName:airFile, sffName:sffFile, defText, airText, cnsText, cmdText, sffBytes:mugenBuildSffV2([pal1, pal2], sprites) };
}
async function mugenSyncCast(force){
  const L = mgb.lib;
  if(!L || typeof L.loadChar !== "function") return;
  const seq = ++mgb.castSeq;
  const curChars = typeof L.charState === "function" ? L.charState() : [null, null];
  const specs = await Promise.all([0, 1].map(async idx => {
    const cfg = mgb.cast[idx] || MUGEN_DEFAULT_CAST[idx];
    if(!cfg || !cfg.id) return { idx, cfg, spec:null };
    const cur = curChars && curChars[idx];
    if(!force && cur && cur.ok && cur.id === cfg.id) return { idx, cfg, reuse:true };
    if(cfg.id.startsWith("demo:")){
      const d = mugenDemoChar(cfg.id.slice(5));
      return {
        idx, cfg,
        spec:{
          id:cfg.id, name:d.name, def:d.defName,
          cnsText:d.cnsText, cmdText:d.cmdText,
          files:[
            { rel:d.defName, blob:new Blob([d.defText], { type:"text/plain" }) },
            { rel:d.airName, blob:new Blob([d.airText], { type:"text/plain" }) },
            { rel:d.sffName, blob:new Blob([d.sffBytes], { type:"application/octet-stream" }) }
          ],
          config:{ enabled:cfg.enabled, x:cfg.x, flip:cfg.flip, scale:cfg.scale, mode:cfg.mode, palIdx:cfg.pal }
        }
      };
    }
    const rec = await kvDb("get", "mugenchar:" + cfg.id);
    if(!rec || !Array.isArray(rec.files) || !rec.files.length) return { idx, cfg, missing:true };
    return {
      idx, cfg,
      spec:{
        id:cfg.id, name:cfg.id, def:rec.def || null, files:rec.files,
        config:{ enabled:cfg.enabled, x:cfg.x, flip:cfg.flip, scale:cfg.scale, mode:cfg.mode, palIdx:cfg.pal }
      }
    };
  }));
  if(seq !== mgb.castSeq) return;
  for(const item of specs){
    if(seq !== mgb.castSeq) return;
    if(item.reuse){ L.setCharSlot?.(item.idx, { enabled:item.cfg.enabled, x:item.cfg.x, flip:item.cfg.flip, scale:item.cfg.scale, mode:item.cfg.mode, palIdx:item.cfg.pal }); continue; }
    if(item.missing || !item.spec){ L.clearChar?.(item.idx); continue; }
    try{ await L.loadChar(item.idx, item.spec); }catch(e){ console.warn("mugenSyncCast slot", item.idx, e); }
  }
  mgb.at = -1e9;
  if(mgb.on && mgb.lib && typeof performance !== "undefined") mugenTick(performance.now());
  mgb.studioRefresh?.();
}

async function mugenEnsureCast(force){
  if(!mgb.lib){
    if(typeof loadScript !== "function") return mgb.lib?.charState?.() || [null, null];
    if(!mgb.castLoading){
      mgb.castLoading = loadScript("vendor/stepgen-mugen.js")
        .then(() => { mgb.lib = window.DayMugen || mgb.lib; })
        .finally(() => { mgb.castLoading = null; });
    }
    await mgb.castLoading;
  }
  if(!mgb.lib) return [null, null];
  await mugenSyncCast(force);
  return mgb.lib?.charState?.() || [null, null];
}

function mugenSetBuddies(on, opts = {}){
  const want = !!on;
  mgb.buddies = want;
  LS.set("ra_mgbuddies", want);
  if(want){
    mugenEnsureCast().catch(() => {});
  } else {
    const cv = mgb.budCv || (typeof document !== "undefined" ? $("#mg_buddies") : null);
    if(cv){
      if(cv.style) cv.style.display = "none";
      if(cv.width && cv.height) cv.getContext?.("2d")?.clearRect?.(0, 0, cv.width, cv.height);
    }
  }
  mgb.studioRefresh?.();
  if(!opts.quiet && typeof flash === "function"){
    flash(want ? "M.U.G.E.N. Fighters Everywhere ON" : "M.U.G.E.N. Fighters Everywhere OFF");
  }
  return want;
}

function mugenReact(kind = "attack", opts = {}){
  const k = String(kind || "attack").toLowerCase();
  const slotOpt = opts.slot;
  let jobs;
  if(k === "clash") jobs = [[0, "attack"], [1, "attack"]];
  else if(k === "hype") jobs = [[0, "win"], [1, "win"]];
  else if(k === "buzz") jobs = [[0, "attack"], [1, "taunt"]];
  else if(k === "miss") jobs = [[1, "taunt"]];
  else if(k === "pal") jobs = (slotOpt === "both" ? [0, 1] : [slotOpt === 1 ? 1 : 0]).map(s => [s, "pal"]);
  else {
    const role = ["attack", "win", "taunt", "idle"].includes(k) ? k : "attack";
    jobs = (slotOpt === "both" ? [0, 1] : [slotOpt === 1 ? 1 : 0]).map(s => [s, role]);
  }
  if(!mgb.lib){
    if(opts.ensure){
      mugenEnsureCast().then(() => mugenReact(k, { ...opts, ensure:false, force:true })).catch(() => {});
      return { ok:false, queued:true, kind:k };
    }
    return { ok:false, slots:[], kind:k };
  }
  const now = typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
  const minGapMs = Number.isFinite(opts.minGapMs) ? opts.minGapMs : 150;
  const force = opts.force === true;
  const cleanLabel = k === "pal" && !opts.label
    ? "PAL SWAP!"
    : (opts.label != null ? String(opts.label).replace(/[^\x20-\x7e]/g, "").trim().slice(0, 22) : "");
  const slots = [];
  let palChanged = false;
  for(const [s, role] of jobs){
    const last = Number.isFinite(mgb.reactAt[s]) ? mgb.reactAt[s] : -1e9;
    if(!force && now >= last && (now - last) < minGapMs) continue;
    mgb.reactAt[s] = now;
    if(role === "pal"){
      const cs = mgb.lib.charState?.()?.[s];
      const pTot = Math.max(2, cs?.palCount || 2);
      const nextPal = ((mgb.cast[s]?.pal || 0) + 1) % pTot;
      mgb.cast[s] = Object.assign({}, mgb.cast[s] || MUGEN_DEFAULT_CAST[s], { pal:nextPal });
      palChanged = true;
      mgb.lib.setCharSlot?.(s, {
        enabled:mgb.cast[s].enabled, x:mgb.cast[s].x, flip:mgb.cast[s].flip,
        scale:mgb.cast[s].scale, mode:mgb.cast[s].mode, palIdx:nextPal
      });
      mgb.lib.triggerChar?.(s, "taunt");
    } else {
      mgb.lib.triggerChar?.(s, role);
    }
    const sfxRole = role === "pal" ? "taunt" : role;
    if(mgb.sfx && sfxRole !== "idle" && (force || (now - (mgb.sfxAt?.[s] ?? -1e9) >= 650))){
      if(!mgb.sfxAt) mgb.sfxAt = [-1e9, -1e9];
      mgb.sfxAt[s] = now;
      mugenPlayCharSfx(s, sfxRole);
    }
    mgb.fx[s] = { kind:k, label:cleanLabel, born:now };
    slots.push(s);
  }
  if(slots.length > 0 || opts.spark){
    if(k === "clash"){
      mgb.lib.spawnSpark?.("heavy", { slot:"center", scale:1.25 });
      mgb.lib.spawnSpark?.("dust", { slot:0 });
      mgb.lib.spawnSpark?.("dust", { slot:1 });
      mgb.lib.showBanner?.(cleanLabel || "CLASH!", { kind:"clash" });
    } else if(k === "super"){
      mgb.lib.spawnSpark?.("super", { slot:"center", scale:1.35 });
      mgb.lib.showBanner?.(cleanLabel || "SUPER FLASH!", { kind:"super" });
    } else if(k === "hype" || k === "win"){
      mgb.lib.spawnSpark?.("super", { slot:slots[0] ?? "center", scale:1.15 });
      if(cleanLabel || (opts.combo | 0) >= 10){
        mgb.lib.showBanner?.(cleanLabel || ((opts.combo | 0) + " HITS!"), { kind:"combo" });
      }
    } else if(k === "guard" || k === "miss"){
      mgb.lib.spawnSpark?.("guard", { slot:slots[0] ?? 1 });
    } else if(k === "dust" || k === "dash"){
      mgb.lib.spawnSpark?.("dust", { slot:slots[0] ?? 0 });
    } else if(k === "attack" || k === "buzz" || opts.spark){
      const spK = opts.spark || ((opts.combo | 0) >= 10 ? "heavy" : "hit");
      mgb.lib.spawnSpark?.(spK, { slot:slots[0] ?? 0 });
      if(cleanLabel || (opts.combo | 0) >= 3){
        mgb.lib.showBanner?.(cleanLabel || ((opts.combo | 0) + " HITS!"), { kind:"combo", dur:900 });
      }
    }
  }
  if(palChanged){ mugenSaveCast(); mgb.studioRefresh?.(); }
  if(mgb.on && slots.length){
    mgb.at = -1e9;
    mugenTick(now);
  }
  return { ok:slots.length > 0, slots, kind:k };
}

function mugenDrawStandaloneChar(slotIdx, g, footX, footY, targetH, opts = {}){
  if(!mgb.lib || typeof mgb.lib.drawCharOn !== "function" || !g) return null;
  const now = Number.isFinite(opts.now) ? opts.now : (typeof performance !== "undefined" ? performance.now() : Date.now());
  const dpr = Number.isFinite(+opts.dpr) && +opts.dpr > 0 ? +opts.dpr : 1;
  const res = mgb.lib.drawCharOn(slotIdx, g, footX, footY, targetH, { ...opts, now });
  if(!res || !res.ok || res.blank) return res;
  const fx = mgb.fx[slotIdx];
  const age = fx ? now - fx.born : 9e9;
  if(fx && fx.label && age >= 0 && age < 1350 && opts.callout !== false){
    const al = age < 950 ? 1 : Math.max(0, 1 - (age - 950) / 400);
    const isCalm = typeof calm === "boolean" && calm;
    const rise = isCalm ? 0 : (age / 1350) * 10 * dpr;
    const fpx = Math.max(9, Math.round(10.5 * dpr));
    const padX = 6 * dpr;
    const pillH = Math.round(fpx + 6 * dpr);
    const cw = (g.canvas && g.canvas.width) || 1280;
    g.save();
    g.globalAlpha = al;
    g.font = `bold ${fpx}px Consolas,monospace`;
    const tw = typeof g.measureText === "function" ? g.measureText(fx.label).width : fx.label.length * fpx * 0.6;
    const pillW = Math.round(tw + padX * 2);
    const px = Math.max(4 * dpr, Math.min(cw - pillW - 4 * dpr, Math.round(res.x + res.w / 2 - pillW / 2)));
    const py = Math.max(3 * dpr, Math.round(res.y - pillH - 4 * dpr - rise));
    g.fillStyle = "rgba(8,12,24,0.88)";
    g.strokeStyle = slotIdx === 1 ? "#ff7af5" : "#5ef2ff";
    g.lineWidth = Math.max(1, 1.4 * dpr);
    if(typeof g.roundRect === "function"){
      g.beginPath();
      g.roundRect(px, py, pillW, pillH, 4 * dpr);
      g.fill();
      g.stroke();
    } else if(typeof g.fillRect === "function"){
      g.fillRect(px, py, pillW, pillH);
      if(typeof g.strokeRect === "function") g.strokeRect(px, py, pillW, pillH);
    }
    g.fillStyle = "#ffd166";
    g.textAlign = "center";
    g.textBaseline = "middle";
    if(typeof g.fillText === "function") g.fillText(fx.label, px + pillW / 2, py + pillH / 2 + 0.5 * dpr);
    g.restore();
  }
  return res;
}

function mugenBuddiesTick(now){
  const cv = mgb.budCv || (typeof document !== "undefined" ? $("#mg_buddies") : null);
  const w = (typeof innerWidth === "number" && innerWidth) || 1280;
  const h = (typeof innerHeight === "number" && innerHeight) || 720;
  const suppressForStage = typeof document !== "undefined" && (
    document.body?.classList?.contains?.("sngstage")
    || document.body?.classList?.contains?.("vpstage")
    || document.body?.classList?.contains?.("pgstage")
    || (typeof stage === "number" && stage > 0 && w < 720)
  );
  if(!mgb.buddies || mgb.on || suppressForStage || (typeof document !== "undefined" && document.hidden)){
    if(cv && cv.style && cv.style.display !== "none"){
      cv.style.display = "none";
      if(cv.width && cv.height) cv.getContext?.("2d")?.clearRect?.(0, 0, cv.width, cv.height);
    }
    return;
  }
  if(typeof document === "undefined" || !document.body) return;
  if(!mgb.lib || typeof mgb.lib.drawCharOn !== "function" || typeof mgb.lib.stepChars !== "function"){
    if(!mgb.castLoading) mugenEnsureCast().catch(() => {});
    return;
  }
  if(now - (mgb.budAt || 0) < 33) return;
  mgb.budAt = now;
  const host = (document.fullscreenElement && document.fullscreenElement === $("#wall")) ? $("#wall") : document.body;
  let el = cv;
  if(!el){
    el = document.createElement("canvas");
    el.id = "mg_buddies";
    el.setAttribute?.("aria-hidden", "true");
    host.append(el);
    mgb.budCv = el;
  } else if(el.parentElement !== host){
    host.append(el);
  }
  if(el.style && el.style.display !== "block") el.style.display = "block";
  const dpr = Math.min(2, (typeof devicePixelRatio === "number" && devicePixelRatio) || 1);
  const wantW = Math.round(w * dpr), wantH = Math.round(h * dpr);
  if(el.width !== wantW || el.height !== wantH){ el.width = wantW; el.height = wantH; }
  const g = el.getContext?.("2d");
  if(!g) return;
  const audioCtx = { bass:typeof bass === "number" ? bass : 0, playing:!!(typeof S === "object" && S.playing), bpm:typeof lockedBpm === "number" ? lockedBpm : 0 };
  mgb.lib.stepChars(now, audioCtx);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, wantW, wantH);
  const isPhone = !!document.body.classList?.contains?.("phone") || w <= 600;
  const isTv = !!(typeof idle === "boolean" && idle);
  const bottomPad = isTv ? 86 : isPhone ? 62 : 20;
  const footY = Math.round((h - bottomPad) * dpr);
  const sidePad = Math.round((isPhone ? 34 : 58) * dpr);
  const targetH = Math.round((isPhone ? 68 : 96) * dpr);
  mugenDrawStandaloneChar(0, g, sidePad, footY, targetH, { flip:false, now, dpr });
  mugenDrawStandaloneChar(1, g, wantW - sidePad, footY, targetH, { flip:true, now, dpr });
}
if(typeof setTimeout === "function") setTimeout(() => { if(mgb.buddies) mugenEnsureCast().catch(() => {}); }, 800);
function mugenDemoStage(id){
  const pal = new Uint8Array(1024);
  const setP = (idx, r, g, b) => { const q = idx * 4; pal[q] = r; pal[q + 1] = g; pal[q + 2] = b; pal[q + 3] = 255; };
  setP(0, 0, 0, 0);   /* index 0 = transparent under mask=1 */
  const mk = (w, h, fn) => {
    const px = new Uint8Array(w * h);
    const pt = (x, y, c) => { x |= 0; y |= 0; if(x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c; };
    const rect = (x, y, rw, rh, c) => { for(let j = y; j < y + rh; j++) for(let i = x; i < x + rw; i++) pt(i, j, c); };
    fn({ w, h, px, pt, rect });
    return px;
  };
  if(id === "sunset_pier"){
    for(let i = 0; i < 16; i++) setP(1 + i, 24 + i * 13, 18 + Math.min(180, i * 10), 68 + (i < 8 ? i * 10 : Math.max(0, (15 - i) * 6)));
    for(let i = 0; i < 12; i++) setP(17 + i, 255, Math.min(255, 225 - i * 12), Math.max(30, 120 - i * 9));
    setP(30, 20, 28, 58); setP(31, 34, 42, 78); setP(32, 64, 54, 96); setP(33, 255, 210, 96); setP(34, 90, 235, 255); setP(35, 255, 110, 185);
    for(let i = 0; i < 8; i++) setP(40 + i, 12 + i * 5, 36 + i * 16, 78 + i * 18);
    setP(48, 255, 230, 165);
    for(let i = 0; i < 8; i++) setP(50 + i, 62 + i * 12, 38 + i * 8, 24 + i * 4);
    setP(58, 28, 18, 14); setP(59, 96, 240, 255);
    const sky = mk(512, 204, ({ w, h, pt }) => {
      for(let y = 0; y < h; y++){
        const base = Math.min(15, Math.floor(y / 12));
        for(let x = 0; x < w; x++) pt(x, y, 1 + Math.min(15, base + (((x ^ y) & 3) === 0 && (y % 12) > 7 ? 1 : 0)));
      }
      for(let y = 52; y < 148; y++) for(let x = 200; x < 312; x++){
        const dx = x - 256, dy = y - 104, r2 = dx * dx + dy * dy;
        if(r2 <= 42 * 42){
          if(y > 110 && (y % 6) === 0) continue;
          pt(x, y, 17 + Math.min(11, Math.floor((y - 62) / 7)));
        }
      }
    });
    const island = mk(320, 96, ({ w, h, rect, pt }) => {
      const spans = [[0,42,46],[40,48,62],[88,30,38],[118,52,70],[170,40,48],[210,60,64],[270,50,44]];
      for(const [sx, sw, sh] of spans){
        rect(sx, h - sh, sw, sh, 30);
        rect(sx + 2, h - sh + 2, 3, sh - 2, 32);
        for(let wy = h - sh + 6; wy < h - 8; wy += 7) for(let wx = sx + 6; wx < sx + sw - 5; wx += 7) pt(wx, wy, ((wx + wy) % 3 === 0) ? 34 : 33);
      }
    });
    const waves = [0, 1, 2, 3].map(fr => mk(256, 70, ({ w, h, pt, rect }) => {
      rect(0, 0, w, h, 40);
      for(let y = 0; y < h; y++){
        const band = 40 + Math.min(7, Math.floor(y / 9));
        for(let x = 0; x < w; x++){
          const ph = (x + fr * 16 + y * 3) % 32;
          let c = band;
          if(y > 10 && y < 60 && ph < 6 && (y % 4) === (fr % 2)) c = 48;
          else if((x + fr * 9 + y) % 19 === 0) c = 46;
          pt(x, y, c);
        }
      }
    }));
    const arcade = mk(320, 110, ({ w, h, rect, pt }) => {
      rect(18, 48, 284, 62, 31); rect(24, 54, 272, 10, 32);
      for(let x = 10; x < w; x += 24){
        const ly = 24 + Math.round(Math.sin(x * 0.08) * 5);
        rect(x, ly, 4, 5, (x / 24) % 2 ? 34 : 33);
        rect(x + 1, ly + 1, 2, 2, 48);
      }
      for(let x = 32; x < 280; x += 22){
        rect(x, 70, 14, 24, 30);
        rect(x + 2, 72, 10, 10, (x % 44 === 32) ? 35 : 34);
      }
    });
    const deck = mk(256, 84, ({ w, h, pt, rect }) => {
      rect(0, 0, w, h, 51);
      for(let y = 0; y < h; y += 6) rect(0, y, w, 1, 58);
      for(let x = 0; x < w; x += 16) for(let y = 0; y < h; y++) pt(x, y, 50);
      rect(0, 0, w, 3, 59); rect(0, 4, w, 2, 56);
    });
    const rail = mk(256, 48, ({ w, h, rect }) => {
      rect(0, 26, w, 4, 31); rect(0, 26, w, 1, 33);
      for(let x = 8; x < w; x += 48){ rect(x, 12, 8, 36, 30); rect(x + 1, 13, 6, 3, 35); }
    });
    const sprites = [
      { g:0, n:0, w:512, h:204, ax:256, ay:0, pixels:sky },
      { g:1, n:0, w:320, h:96, ax:160, ay:0, pixels:island },
      ...waves.map((px, i) => ({ g:2, n:i, w:256, h:70, ax:128, ay:0, pixels:px })),
      { g:3, n:0, w:320, h:110, ax:160, ay:0, pixels:arcade },
      { g:4, n:0, w:256, h:84, ax:128, ay:0, pixels:deck },
      { g:5, n:0, w:256, h:48, ax:128, ay:0, pixels:rail }
    ];
    const defText = [
      "[Info]", 'name = "Sunset Arcade Pier"', 'displayname = "Sunset Arcade Pier"', 'author = "DayAmp Procedural SFF v2"', "mugenversion = 1.0", "",
      "[Camera]", "startx = 0", "starty = 0", "boundleft = -96", "boundright = 96", "boundhigh = -24", "boundlow = 0", "tension = 50", "verticalfollow = 0.2", "overdrawhigh = 24", "",
      "[StageInfo]", "zoffset = 210", "localcoord = 320, 240", "xscale = 1", "yscale = 1", "hires = 0", "",
      "[BGdef]", "spr = sunset_pier.sff", "debugbg = 0", "",
      "[BG Sky]", "type = normal", "spriteno = 0, 0", "layerno = 0", "start = 0, -24", "delta = 0.08, 0.05", "mask = 0", "",
      "[BG Island]", "type = normal", "spriteno = 1, 0", "layerno = 0", "start = 0, 72", "delta = 0.24, 0.12", "tile = 1, 0", "mask = 1", "",
      "[BG Harbor]", "type = anim", "actionno = 20", "layerno = 0", "start = 0, 128", "delta = 0.44, 0.24", "tile = 1, 0", "",
      "[BG Pier Arcade]", "type = normal", "spriteno = 3, 0", "layerno = 0", "start = 0, 78", "delta = 0.72, 0.45", "tile = 1, 0", "mask = 1", "",
      "[BG Boardwalk]", "type = parallax", "spriteno = 4, 0", "layerno = 0", "start = 0, 174", "delta = 1, 1", "xscale = 1, 1.75", "tile = 1, 0", "mask = 0", "",
      "[BG Bollards]", "type = normal", "spriteno = 5, 0", "layerno = 1", "start = 0, 200", "delta = 1.25, 1", "tile = 1, 0", "mask = 1", "",
      "[Begin Action 20]", "2,0, 0,0, 12", "2,1, 0,0, 12", "2,2, 0,0, 12", "2,3, 0,0, 12"
    ].join("\n");
    return { id, name:"Sunset Arcade Pier", defName:"sunset_pier.def", sffName:"sunset_pier.sff", defText, sffBytes:mugenBuildSffV2(pal, sprites) };
  }
  for(let i = 0; i < 16; i++) setP(1 + i, 9 + i * 7, 10 + i * 2, 34 + i * 7);   /* 1..16 twilight violet/indigo */
  for(let i = 0; i < 12; i++) setP(17 + i, 255, Math.min(255, 224 - i * 14), Math.max(40, 110 - i * 6));   /* 17..28 synthwave sun */
  setP(30, 14, 18, 42); setP(31, 24, 30, 68); setP(32, 38, 46, 98);   /* city buildings */
  setP(33, 56, 244, 255); setP(34, 255, 68, 210); setP(35, 255, 214, 82); setP(36, 118, 255, 134);   /* neon accents */
  setP(37, 255, 255, 255);   /* bright stars */
  setP(40, 22, 16, 44); setP(41, 34, 24, 66); setP(42, 74, 242, 255); setP(43, 255, 64, 206);   /* floor & neon laser grid */
  const sky = mk(512, 208, ({ w, h, pt }) => {
    for(let y = 0; y < h; y++){
      const band = Math.min(15, Math.floor(y / 13));
      for(let x = 0; x < w; x++) pt(x, y, 1 + Math.min(15, band + (((x * 3 + y) % 11) > 8 && band < 15 ? 1 : 0)));
    }
    for(let i = 0; i < 95; i++){
      const sx = (i * 97 + 19) % w, sy = (i * 43 + 7) % 116;
      pt(sx, sy, (i % 5 === 0) ? 37 : (i % 3 === 0 ? 33 : 16));
    }
    for(let y = 44; y < 148; y++) for(let x = 204; x < 308; x++){
      const dx = x - 256, dy = y - 96;
      if(dx * dx + dy * dy <= 46 * 46){
        if(y > 96 && (y % 6) >= 4) continue;
        pt(x, y, 17 + Math.min(11, Math.floor((y - 50) / 8)));
      }
    }
  });
  const skyline = mk(320, 112, ({ h, rect, pt }) => {
    const bld = [[0,36,78],[34,42,96],[74,28,64],[100,48,104],[146,34,74],[178,50,92],[226,38,82],[262,58,98]];
    for(const [bx, bw, bh] of bld){
      rect(bx, h - bh, bw, bh, 30); rect(bx, h - bh, bw, 2, 33); rect(bx, h - bh, 2, bh, 31);
      if(bh > 88) rect(bx + (bw >> 1), h - bh - 12, 2, 12, 34);
      for(let wy = h - bh + 8; wy < h - 8; wy += 7) for(let wx = bx + 5; wx < bx + bw - 5; wx += 6){
        if(((wx + wy) % 5) === 0) continue;
        pt(wx, wy, ((wx + wy) % 7 === 0) ? 34 : ((wx % 4 === 0) ? 33 : 35)); pt(wx + 1, wy, ((wx + wy) % 7 === 0) ? 34 : 33);
      }
    }
  });
  const towers = mk(320, 120, ({ h, rect }) => {
    const units = [[16,52,72],[96,64,88],[194,48,66],[252,58,84]];
    for(const [ux, uw, uh] of units){
      rect(ux, h - uh, uw, uh, 31); rect(ux + 2, h - uh, uw - 4, 3, 34);
      rect(ux + 6, h - uh + 10, uw - 12, 8, 32);
      rect(ux + 10, h - uh - 14, 3, 14, 33); rect(ux + uw - 14, h - uh - 10, 8, 4, 35);
    }
  });
  const eqFrames = [0, 1, 2, 3].map(fr => mk(96, 44, ({ rect }) => {
    rect(2, 2, 92, 40, 31); rect(2, 2, 92, 2, 33); rect(2, 40, 92, 2, 34); rect(2, 2, 2, 40, 33); rect(92, 2, 2, 40, 34);
    const heights = [[14,24,18,30,22,12,26],[22,16,30,20,28,18,14],[18,30,14,26,16,28,20],[28,12,24,16,30,22,18]][fr];
    for(let b = 0; b < heights.length; b++){
      const bh = heights[b], bx = 10 + b * 11;
      for(let y = 36 - bh; y < 36; y += 3) rect(bx, y, 8, 2, y < 18 ? 34 : y < 26 ? 35 : 33);
    }
  }));
  const deck = mk(256, 84, ({ w, h, pt, rect }) => {
    rect(0, 0, w, h, 40);
    for(let y = 0; y < h; y += 8) rect(0, y, w, 1, y < 16 ? 43 : 42);
    for(let x = 0; x < w; x += 16) for(let y = 0; y < h; y++) pt(x, y, y < 24 ? 43 : 42);
    rect(0, 0, w, 2, 33);
  });
  const rail = mk(256, 54, ({ w, rect }) => {
    rect(0, 26, w, 3, 32); rect(0, 26, w, 1, 33);
    rect(0, 42, w, 12, 30);
    for(let x = 12; x < w; x += 64){ rect(x, 12, 6, 42, 31); rect(x + 1, 10, 4, 4, 34); }
  });
  const sprites = [
    { g:0, n:0, w:512, h:208, ax:256, ay:0, pixels:sky },
    { g:1, n:0, w:320, h:112, ax:160, ay:0, pixels:skyline },
    { g:2, n:0, w:320, h:120, ax:160, ay:0, pixels:towers },
    ...eqFrames.map((px, i) => ({ g:3, n:i, w:96, h:44, ax:48, ay:0, pixels:px })),
    { g:4, n:0, w:256, h:84, ax:128, ay:0, pixels:deck },
    { g:5, n:0, w:256, h:54, ax:128, ay:0, pixels:rail }
  ];
  const defText = [
    "[Info]", 'name = "Neon Rooftop 1995"', 'displayname = "Neon Rooftop 1995"', 'author = "DayAmp Procedural SFF v2"', "mugenversion = 1.0", "",
    "[Camera]", "startx = 0", "starty = 0", "boundleft = -96", "boundright = 96", "boundhigh = -24", "boundlow = 0", "tension = 50", "verticalfollow = 0.2", "overdrawhigh = 24", "",
    "[StageInfo]", "zoffset = 212", "localcoord = 320, 240", "xscale = 1", "yscale = 1", "hires = 0", "",
    "[BGdef]", "spr = neon_rooftop.sff", "debugbg = 0", "",
    "[BG Sky]", "type = normal", "spriteno = 0, 0", "layerno = 0", "start = 0, -24", "delta = 0.08, 0.05", "mask = 0", "",
    "[BG Skyline]", "type = normal", "spriteno = 1, 0", "layerno = 0", "start = 0, 68", "delta = 0.28, 0.15", "tile = 1, 0", "mask = 1", "",
    "[BG Towers]", "type = normal", "spriteno = 2, 0", "layerno = 0", "start = 0, 62", "delta = 0.52, 0.32", "tile = 1, 0", "mask = 1", "",
    "[BG NeonSign]", "type = anim", "actionno = 10", "layerno = 0", "start = 44, 52", "delta = 0.52, 0.32", "trans = add", "alpha = 220, 256", "",
    "[BG Deck]", "type = parallax", "spriteno = 4, 0", "layerno = 0", "start = 0, 172", "delta = 1, 1", "xscale = 1, 1.85", "tile = 1, 0", "mask = 0", "",
    "[BG Rail]", "type = normal", "spriteno = 5, 0", "layerno = 1", "start = 0, 198", "delta = 1.25, 1", "tile = 1, 0", "mask = 1", "",
    "[Begin Action 10]", "3,0, 0,0, 10", "3,1, 0,0, 10", "3,2, 0,0, 10", "3,3, 0,0, 10"
  ].join("\n");
  return { id, name:"Neon Rooftop 1995", defName:"neon_rooftop.def", sffName:"neon_rooftop.sff", defText, sffBytes:mugenBuildSffV2(pal, sprites) };
}
async function mugenUse(name){
  if(!name){
    mgb.useSeq = (mgb.useSeq || 0) + 1;
    mgb.castSeq++;
    mgb.busy = false;
    mgb.on = false; mgb.name = ""; mgb.demoId = ""; mgb.camY = 0; mgb.scenePreset = "";
    LS.set("ra_mgstage", "");
    document.body.classList.remove("mgbg", "mg-crt");
    mugenClearSuperFlash();
    mgb.lib?.freeChars?.();
    mgb.lib?.free();
    mugenUi();
    if(typeof photoSyncDomAttrs === "function") photoSyncDomAttrs();
    if(typeof vizSyncBar === "function") vizSyncBar();
    if(typeof fsHudSync === "function") fsHudSync();
    mgb.studioRefresh?.();
    return;
  }
  if(mgb.busy) return;
  const mySeq = (mgb.useSeq = (mgb.useSeq || 0) + 1);
  mgb.busy = true;
  try{
    let stageName = name, files = [], fixedDef = null, demoId = "";
    if(name.startsWith("demo:")){
      demoId = name.slice(5);
      const demo = mugenDemoStage(demoId);
      stageName = demo.name;
      files = [{ rel:demo.defName, blob:new Blob([demo.defText], { type:"text/plain" }) }, { rel:demo.sffName, blob:new Blob([demo.sffBytes], { type:"application/octet-stream" }) }];
      fixedDef = demo.defName;
    } else {
      const rec = await kvDb("get", "mugen:" + name);
      if(mySeq !== mgb.useSeq) return;
      if(!rec || !Array.isArray(rec.files) || !rec.files.length) throw new Error("that stage is no longer stored here");
      files = rec.files;
      if(typeof rec.def === "string") fixedDef = rec.def;
    }
    if(!mgb.lib){
      await loadScript("vendor/stepgen-mugen.js");
      if(mySeq !== mgb.useSeq) return;
      mgb.lib = window.DayMugen;
    }
    const L = mgb.lib; L.free(); L.FILES.clear(); let def = null;
    for(const f of files){ if(typeof f.rel !== "string" || !(f.blob instanceof Blob)) continue; L.FILES.set(("s/" + f.rel).toLowerCase(), f.blob); if(/\.def$/i.test(f.rel) && (!def || f.rel.split("/").length < def.split("/").length)) def = f.rel; }
    if(fixedDef && files.some(f => f.rel === fixedDef)) def = fixedDef;   /* one stage of a pack or demo */
    if(!def) throw new Error("no .def in that folder");
    L.MG.list = [{ id:"s", folder:"s", def, name:stageName }]; L.MG.listed = true; L.MG.pick = "s"; flash("Loading the stage...");
    const st = await L.load("s");
    if(mySeq !== mgb.useSeq){ if(!mgb.on && !mgb.busy){ L.freeChars?.(); L.free(); } return; }
    if(!st || !st.ok) throw new Error((st?.warnings || []).slice(-1)[0] || "nothing in it could be drawn");
    await mugenSyncCast();
    if(mySeq !== mgb.useSeq){ if(!mgb.on && !mgb.busy){ L.freeChars?.(); L.free(); } return; }
    ph.on = false; document.body.classList.remove("phbg"); photoSyncDomAttrs(); LS.set("ra_bg", "mugen");
    mgb.on = true; mgb.name = name; mgb.demoId = demoId; mgb.camY = 0; mgb.scenePreset = ""; LS.set("ra_mgstage", name); document.body.classList.add("mgbg");
    mugenClearSuperFlash();
    if(mgb.motifStyle === "custom" && mgb.motifName && !mgb.motifData){
      await mugenUseMotif(mgb.motifName, { quiet:true }).catch(() => {});
    }
    if(!wall && !stage && !document.body.classList.contains("sngstage") && !document.body.classList.contains("pgstage")) setWall(true);
    mugenApplyPrefs();
    flash("Stage: " + stageName + (st.warnings.length ? " (" + st.warnings.length + " warnings)" : ""));
  }catch(e){
    if(mySeq === mgb.useSeq){
      mgb.on = false; mgb.demoId = "";
      document.body.classList.remove("mgbg", "mg-crt");
      mugenClearSuperFlash();
      flash("Stage not loaded: " + (e?.message || "it would not read"));
    }
  }finally{
    if(mySeq === mgb.useSeq){
      mgb.busy = false;
      mugenUi();
      if(typeof vizSyncBar === "function") vizSyncBar();
      if(typeof fsHudSync === "function") fsHudSync();
      mgb.studioRefresh?.();
    }
  }
}
function mugenUseDemo(id){ return bgUse("mugen", "demo:" + id); }
async function mugenUnzipArchive(buf, opts){
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for(let i = Math.max(0, b.length - 65557); i <= b.length - 22; i++){
    if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
  }
  if(eocd < 0) throw new Error("not a valid .zip archive");
  const total = dv.getUint16(eocd + 10, true), cdOff = dv.getUint32(eocd + 16, true);
  if(total > 2000 || cdOff >= b.length) throw new Error("zip directory too large or corrupt");
  const allowAct = !!(opts && opts.allowAct);
  const allowSnd = !!(opts && opts.allowSnd);
  const allowFnt = !!(opts && opts.allowFnt);
  const allowCnsData = !!(opts && opts.allowCnsData);
  const maxTotal = opts && Number.isFinite(opts.maxTotalBytes) ? opts.maxTotalBytes : 256 * 1024 * 1024;
  const maxEntry = opts && Number.isFinite(opts.maxEntryBytes) ? opts.maxEntryBytes : 400e6;
  const exts = ["def", "sff", "air"];
  if(allowAct) exts.push("act");
  if(allowSnd) exts.push("snd");
  if(allowFnt) exts.push("fnt");
  if(allowCnsData) exts.push("cns", "cmd");
  const extRe = allowCnsData
    ? new RegExp("(?:\\.(" + exts.join("|") + ")|(?:cns|cmd)[^/]*\\.txt)$", "i")
    : new RegExp("\\.(" + exts.join("|") + ")$", "i");
  const scriptRe = allowSnd ? /\.(cns|cmd|st|st\d+)$/i : /\.(cns|cmd|st|st\d+|snd)$/i;
  const dec = new TextDecoder(), entries = [], rejected = [], ignoredScripts = [];
  let p = cdOff, totalBytes = 0;
  for(let i = 0; i < total && p + 46 <= b.length; i++){
    if(dv.getUint32(p, true) !== 0x02014b50) break;
    const comp = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const fnLen = dv.getUint16(p + 28, true), exLen = dv.getUint16(p + 30, true), cmLen = dv.getUint16(p + 32, true), lhOff = dv.getUint32(p + 42, true);
    const rawName = dec.decode(b.subarray(p + 46, p + 46 + fnLen)).replace(/\\/g, "/");
    p += 46 + fnLen + exLen + cmLen;
    if(!rawName || rawName.endsWith("/")) continue;
    const parts = rawName.split("/").filter(s => s && s !== ".");
    if(/\0/.test(rawName) || rawName.startsWith("/") || /^[a-z]:/i.test(rawName) || parts.includes("..")){ rejected.push({ path:rawName, reason:"path traversal" }); continue; }
    const rel = parts.join("/"), baseName = parts[parts.length - 1] || rawName;
    if(scriptRe.test(rel)){
      ignoredScripts.push(rel);
      if(!allowCnsData || !/\.(cns|cmd)$/i.test(rel)) continue;
    }
    if(!extRe.test(rel)) continue;
    const entryCap = /\.snd$/i.test(rel) ? Math.min(maxEntry, 32 * 1024 * 1024)
      : /\.fnt$/i.test(rel) ? Math.min(maxEntry, 8 * 1024 * 1024)
      : (/\.(cns|cmd)$/i.test(rel) || /(?:cns|cmd)[^/]*\.txt$/i.test(rel)) ? Math.min(maxEntry, 2 * 1024 * 1024)
      : maxEntry;
    if(usize > entryCap || totalBytes + usize > maxTotal){ rejected.push({ path:rel, reason:"over size cap" }); continue; }
    if(lhOff + 30 > b.length || dv.getUint32(lhOff, true) !== 0x04034b50){ rejected.push({ path:rel, reason:"bad local header" }); continue; }
    const lfn = dv.getUint16(lhOff + 26, true), lex = dv.getUint16(lhOff + 28, true), dOff = lhOff + 30 + lfn + lex;
    if(dOff + csize > b.length){ rejected.push({ path:rel, reason:"truncated entry" }); continue; }
    const rawData = b.subarray(dOff, dOff + csize);
    let data = null;
    if(comp === 0) data = rawData;
    else if(comp === 8 && typeof DecompressionStream === "function"){
      const ds = new DecompressionStream("deflate-raw"), rd = new Response(new Blob([rawData]).stream().pipeThrough(ds)).body.getReader();
      const chunks = []; let got = 0;
      for(;;){ const { value, done } = await rd.read(); if(done) break; got += value.length; if(got > entryCap || totalBytes + got > maxTotal){ try{ rd.cancel(); }catch{} throw new Error("inflated entry over cap"); } chunks.push(value); }
      data = new Uint8Array(got); let o = 0; for(const ch of chunks){ data.set(ch, o); o += ch.length; }
    } else { rejected.push({ path:rel, reason:"unsupported compression " + comp }); continue; }
    totalBytes += data.length;
    entries.push({ rel, name:baseName, bytes:data });
  }
  return { entries, rejected, ignoredScripts };
}
async function mugenReadDropItems(dt){
  if(!dt) return [];
  const collected = [];
  const readEntry = async (entry, prefix) => {
    if(!entry) return;
    if(entry.isFile){
      const file = await new Promise(res => entry.file(res, () => res(null)));
      if(file){ file._rel = prefix + file.name; collected.push(file); }
    } else if(entry.isDirectory){
      const r = entry.createReader();
      const all = [];
      for(;;){
        const batch = await new Promise(res => r.readEntries(res, () => res([])));
        if(!batch || !batch.length) break;
        all.push(...batch);
      }
      for(const sub of all) await readEntry(sub, prefix + entry.name + "/");
    }
  };
  if(dt.items && [...dt.items].some(it => typeof it.webkitGetAsEntry === "function")){
    for(const it of [...dt.items]){
      const ent = it.webkitGetAsEntry?.();
      if(ent) await readEntry(ent, "");
    }
  }
  return collected.length ? collected : [...(dt.files || [])];
}
async function mugenProbeZip(file){
  if(!file || !/\.zip$/i.test(file.name || "") || file.size > 256 * 1024 * 1024) return false;
  try{
    const tailLen = Math.min(file.size, 65557);
    const tailSlice = typeof file.slice === "function" ? file.slice(file.size - tailLen, file.size) : file;
    const probe = new Uint8Array(await tailSlice.arrayBuffer());
    if(probe.length < 22) return false;
    const dv = new DataView(probe.buffer, probe.byteOffset, probe.byteLength);
    let eocd = -1;
    for(let i = probe.length - 22; i >= 0; i--){
      if(dv.getUint32(i, true) === 0x06054b50){ eocd = i; break; }
    }
    if(eocd < 0) return false;
    const total = dv.getUint16(eocd + 10, true);
    const cdSize = dv.getUint32(eocd + 12, true);
    const cdOff = dv.getUint32(eocd + 16, true);
    const baseTail = file.size - tailLen;
    let cdBuf = probe, pp = 0;
    if(cdOff >= baseTail && (cdOff - baseTail) + cdSize <= probe.length){
      pp = cdOff - baseTail;
    } else if(typeof file.slice === "function" && cdSize > 0 && cdSize < 16 * 1024 * 1024 && cdOff + cdSize <= file.size){
      cdBuf = new Uint8Array(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
      pp = 0;
    } else {
      return false;
    }
    const cdDv = new DataView(cdBuf.buffer, cdBuf.byteOffset, cdBuf.byteLength);
    const dec = new TextDecoder();
    let hasDef = false, hasData = false, hasSelect = false;
    for(let i = 0; i < total && pp + 46 <= cdBuf.length; i++){
      if(cdDv.getUint32(pp, true) !== 0x02014b50) break;
      const fnL = cdDv.getUint16(pp + 28, true), exL = cdDv.getUint16(pp + 30, true), cmL = cdDv.getUint16(pp + 32, true);
      const nm = dec.decode(cdBuf.subarray(pp + 46, pp + 46 + fnL));
      if(/select\.def$/i.test(nm)) hasSelect = true;
      if(/\.def$/i.test(nm)) hasDef = true;
      if(/\.(sff|fnt)$/i.test(nm)) hasData = true;
      if((hasDef && hasData) || hasSelect) return true;
      pp += 46 + fnL + exL + cmL;
    }
    return (hasDef && hasData) || hasSelect;
  }catch{ return false; }
}
function mugenSetImportStatus(msg = "", busy = false){
  if(typeof document === "undefined") return;
  for(const node of [$("#mgs_import_stat"), $("#mgf_sel_imp_stat")]){
    if(!node) continue;
    node.textContent = String(msg || "");
    node.hidden = !msg;
    node.classList?.toggle?.("busy", !!busy);
  }
}
async function mugenAddZip(file, probeOnlyIfSkin){
  if(!file) return false;
  try{
    if(probeOnlyIfSkin && file.size <= 16e6){
      if(!await mugenProbeZip(file)) return false;
    }
    const buf = await file.arrayBuffer();
    const { entries, rejected } = await mugenUnzipArchive(buf);
    if(!entries.some(e => /\.def$/i.test(e.rel)) || !entries.some(e => /\.sff$/i.test(e.rel))){
      if(probeOnlyIfSkin) return false;
      flash("No .def + .sff stage found in that .zip" + (rejected.length ? " (" + rejected[0].reason + ")" : ""));
      return false;
    }
    const zipTop = mgName(file.name.replace(/\.zip$/i, "")) || "Stage";
    const files = entries.map(e => {
      const b = new Blob([e.bytes], { type:/\.def|\.air/i.test(e.rel) ? "text/plain" : "application/octet-stream" });
      b.name = e.name; b._rel = (e.rel.includes("/") ? e.rel : zipTop + "/" + e.rel);
      return b;
    });
    await mugenAdd(files);
    return true;
  }catch(e){
    if(probeOnlyIfSkin) return false;
    flash("Zip import failed: " + (e?.message || "corrupt archive"));
    return false;
  }
}
async function mugenAdd(files, opts = {}){
  const list = [...files];
  if(list.length === 1 && /\.zip$/i.test(list[0].name)) return mugenAddZip(list[0], false);
  const keep = list.filter(f => /\.(def|sff|air)$/i.test(f.name) && f.size <= 400e6).slice(0, 400), total = keep.reduce((a, f) => a + f.size, 0);
  const defs = keep.filter(f => /\.def$/i.test(f.name));
  if(defs.length > 1 && total <= 512e6) return mugenAddPack(keep, defs, opts);   /* a pack: every .def is a stage of its own */
  if(!keep.some(f => /\.def$/i.test(f.name)) || !keep.some(f => /\.sff$/i.test(f.name))){
    if(!opts.quiet) flash("That pick has no stage in it (needs a .def and its .sff)");
    return null;
  }
  if(total > 512e6){
    if(!opts.quiet) flash("That stage is too big (over 512 MB)");
    return null;
  }
  const rel = f => { const p = (f._rel || f.webkitRelativePath || f.name).split("/"); return (p.length > 1 ? p.slice(1) : p).join("/"); };
  const top = ((keep[0]._rel || keep[0].webkitRelativePath || "").split("/")[0]) || "", name = mgName(top || keep.find(f => /\.def$/i.test(f.name)).name.replace(/\.def$/i, "")) || "Stage";
  if(!await kvDb("put", "mugen:" + name, { files:keep.map(f => ({ rel:rel(f), blob:f })) })){
    if(!opts.quiet) flash("The browser would not store that stage");
    return null;
  }
  const was = mgb.list.includes(name), prev = mgb.on ? mgb.name : "";
  if(!was){
    mgb.list.push(name);
    if(mgb.list.length > 64) mgb.list = mgb.list.slice(-64);
    LS.set("ra_mglist", mgb.list);
  }
  if(opts.deferActivate) return name;
  await mugenUse(name);
  if(!mgb.on && !was){ mgb.list = mgb.list.filter(x => x !== name); LS.set("ra_mglist", mgb.list); kvDb("del", "mugen:" + name); if(prev) await mugenUse(prev); return null; }
  return name;
}
async function mugenAddPack(keep, defs, opts = {}){
  const rel = f => { const p = (f._rel || f.webkitRelativePath || f.name).split("/"); return (p.length > 1 ? p.slice(1) : p).join("/"); }, base = n => n.split(/[\\/]/).pop().toLowerCase(), dir = r => r.split("/").slice(0, -1).join("/");
  const added = [];
  if(!opts.quiet) flash("Reading " + defs.length + " stages...");
  for(const d of defs.slice(0, 64)){
    let spr = "";
    try{ spr = (/^\s*spr\s*=\s*"?([^";\r\n]+?)"?\s*(;.*)?$/im.exec(await d.text()) || [])[1] || ""; }catch{}
    const want = spr ? base(spr.trim()) : base(d.name).replace(/\.def$/, ".sff"), here = dir(rel(d));
    const sff = keep.find(f => /\.sff$/i.test(f.name) && base(f.name) === want) || keep.find(f => /\.sff$/i.test(f.name) && dir(rel(f)) === here);
    if(!sff) continue;
    const parts = [d, sff, ...keep.filter(f => /\.air$/i.test(f.name) && dir(rel(f)) === here)], name = mgName(d.name.replace(/\.def$/i, "")) || "Stage";
    const files = parts.map(f => ({ rel:f === sff && spr ? rel(f).replace(/[^/]*$/, "") + spr.trim().split(/[\\/]/).pop() : rel(f), blob:f }));
    if(!await kvDb("put", "mugen:" + name, { files, def:rel(d) })) continue;
    if(!mgb.list.includes(name)) mgb.list.push(name);
    added.push(name);
  }
  mgb.list = mgb.list.slice(-64);
  LS.set("ra_mglist", mgb.list);
  if(!added.length){
    if(!opts.quiet) flash("None of those stages could be read (each needs a .def and its .sff)");
    return added;
  }
  if(!opts.quiet) flash(added.length + " stages added. Pick one from the backdrop menu.");
  if(!opts.deferActivate) await mugenUse(added[0]);
  return added;
}
function mugenPick(){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true }); inp.webkitdirectory = true; inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, "auto"); }; inp.click(); }
function mugenPickZip(){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:".zip,application/zip" }); inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, "auto"); }; inp.click(); }
function mugenPickFiles(){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:".def,.sff,.air,.act,.snd,.fnt,.zip" }); inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, "auto"); }; inp.click(); }
function mugenPickBulkZips(){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:".zip,.def,.sff,.air,.act,.snd,.fnt" }); inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, "auto"); }; inp.click(); }
function mugenPickBulkFolder(){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true }); inp.webkitdirectory = true; inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, "auto"); }; inp.click(); }
async function mugenCharAddZip(file, slotIdx, opts = {}){
  if(!file) return null;
  try{
    const buf = await file.arrayBuffer();
    const { entries, rejected, ignoredScripts } = await mugenUnzipArchive(buf, { allowAct:true, allowSnd:true, allowCnsData:true, maxTotalBytes:128 * 1024 * 1024, maxEntryBytes:128 * 1024 * 1024 });
    if(!entries.some(e => /\.def$/i.test(e.rel)) || !entries.some(e => /\.sff$/i.test(e.rel))){
      if(!opts.quiet) flash("No .def + .sff fighter found in that .zip" + (rejected.length ? " (" + rejected[0].reason + ")" : ""));
      return null;
    }
    const zipTop = mgCharName(file.name.replace(/\.zip$/i, ""));
    const files = entries.map(e => {
      const isTxt = /\.(def|air|cns|cmd)$/i.test(e.rel) || /(?:cns|cmd)[^/]*\.txt$/i.test(e.rel);
      const b = new Blob([e.bytes], { type:isTxt ? "text/plain" : "application/octet-stream" });
      b.name = e.name; b._rel = e.rel.includes("/") ? e.rel : zipTop + "/" + e.rel;
      return b;
    });
    return await mugenCharAdd(files, slotIdx, zipTop, ignoredScripts, opts);
  }catch(e){
    if(!opts.quiet) flash("Fighter .zip import failed: " + (e?.message || "corrupt archive"));
    return null;
  }
}
async function mugenCharAdd(files, slotIdx = 0, fallbackName = "", extraIgnored = [], opts = {}){
  const list = [...(files || [])];
  if(!list.length) return null;
  if(list.length === 1 && /\.zip$/i.test(list[0].name)) return mugenCharAddZip(list[0], slotIdx, opts);
  const safePath = raw => {
    const s = String(raw || "").replace(/\\/g, "/").trim();
    if(!s || /\0/.test(s) || s.startsWith("/") || /^[a-z]:/i.test(s)) return null;
    const parts = s.split("/").filter(x => x && x !== ".");
    if(!parts.length || parts.includes("..")) return null;
    return parts;
  };
  const ignoredSet = new Set(Array.isArray(extraIgnored) ? extraIgnored : []);
  const valid = [];
  for(const f of list){
    const rawRel = f._rel || f.webkitRelativePath || f.name;
    const parts = safePath(rawRel);
    if(!parts) continue;
    const relFull = parts.join("/");
    if(/\.(cns|cmd|st|st\d+)$/i.test(relFull)){
      ignoredSet.add(relFull);
      if(!/\.(cns|cmd)$/i.test(relFull)) continue;
    }
    const isTxt = /\.(def|air|cns|cmd)$/i.test(relFull) || /(?:cns|cmd)[^/]*\.txt$/i.test(relFull);
    if(!isTxt && !/\.(sff|act|snd)$/i.test(relFull)) continue;
    const cap = /\.act$/i.test(relFull) ? 4096 : isTxt ? 2 * 1024 * 1024 : /\.snd$/i.test(relFull) ? 32 * 1024 * 1024 : 128 * 1024 * 1024;
    if(f.size > cap) continue;
    valid.push({ f, parts, relFull });
  }
  const ignored = [...ignoredSet];
  const prio = r => /\.def$/i.test(r) ? 0 : /\.sff$/i.test(r) ? 1 : /\.air$/i.test(r) ? 2 : /\.(cns|cmd)$/i.test(r) || /(?:cns|cmd)[^/]*\.txt$/i.test(r) ? 3 : /\.snd$/i.test(r) ? 4 : 5;
  valid.sort((a, b) => prio(a.relFull) - prio(b.relFull) || a.parts.length - b.parts.length);
  const keep = valid.slice(0, 80);
  const total = keep.reduce((a, x) => a + x.f.size, 0);
  if(total > 128 * 1024 * 1024){ if(!opts.quiet) flash("Fighter exceeds 128 MB data cap"); return null; }
  if(!keep.some(x => /\.def$/i.test(x.relFull)) || !keep.some(x => /\.sff$/i.test(x.relFull))){
    if(!opts.quiet) flash("That pick has no fighter in it (needs a .def and its .sff)");
    return null;
  }
  const firstRoot = keep[0].parts.length > 1 ? keep[0].parts[0] : "";
  const sharedRoot = firstRoot && keep.every(x => x.parts.length > 1 && x.parts[0] === firstRoot);
  const entries = keep.map(x => ({ rel:(sharedRoot ? x.parts.slice(1) : x.parts).join("/"), blob:x.f })).sort((a, b) => a.rel.split("/").length - b.rel.split("/").length);
  let defRel = null, defDisplay = "", bestScore = -1e9;
  const folderHint = (fallbackName || (sharedRoot ? firstRoot : "")).toLowerCase().replace(/[^a-z0-9]/g, "");
  for(const ent of entries){
    if(!/\.def$/i.test(ent.rel)) continue;
    let txt = "";
    try{ txt = await ent.blob.text(); }catch{}
    if(/^\s*\[bgdef\]/im.test(txt) || /^\s*\[scenedef\]/im.test(txt)) continue;
    const hasFiles = /^\s*\[files\]/im.test(txt);
    const hasSprite = /^\s*sprite\s*=/im.test(txt);
    const hasAnim = /^\s*anim\s*=/im.test(txt);
    const hasCmd = /^\s*cmd\s*=/im.test(txt);
    if(!hasFiles && !hasSprite) continue;
    let score = 0;
    if(hasFiles && hasSprite) score += 100;
    if(hasAnim) score += 30;
    if(hasCmd) score += 20;
    score -= ent.rel.split("/").length * 10;
    const stem = ent.rel.split("/").pop().replace(/\.def$/i, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if(folderHint && stem === folderHint) score += 25;
    if(score > bestScore){
      bestScore = score;
      defRel = ent.rel;
      const m = /^\s*(?:displayname|name)\s*=\s*"?([^";\r\n]+?)"?\s*(?:;.*)?$/im.exec(txt);
      defDisplay = m ? m[1].trim() : "";
    }
  }
  if(!defRel){ if(!opts.quiet) flash("No character [Files] .def found"); return null; }
  const rawName = fallbackName || (sharedRoot ? firstRoot : "") || defDisplay || defRel.replace(/\.def$/i, "");
  const name = mgCharName(rawName);
  const skipEquip = !!opts.skipEquip;
  const slot = skipEquip ? 1 : (slotIdx === 1 ? 1 : 0);
  if(!mgb.lib){ await loadScript("vendor/stepgen-mugen.js"); mgb.lib = window.DayMugen; }
  const L = mgb.lib;
  if(!L || typeof L.loadChar !== "function"){ if(!opts.quiet) flash("Character engine unavailable"); return null; }
  const loaded = await L.loadChar(slot, {
    id:name, name, def:defRel, files:entries,
    config:{ enabled:true, x:mgb.cast[slot]?.x ?? MUGEN_DEFAULT_CAST[slot].x, flip:mgb.cast[slot]?.flip ?? (slot === 1), scale:mgb.cast[slot]?.scale ?? 1, mode:mgb.cast[slot]?.mode ?? "auto", palIdx:0 }
  });
  if(!loaded || !loaded.ok){
    if(!skipEquip && !opts.deferSync) await mugenSyncCast();
    if(!opts.quiet) flash("Fighter not loaded: " + ((loaded?.warnings || []).slice(-1)[0] || "invalid .def/.sff"));
    return null;
  }
  try{
    const port = L.charPortrait?.(slot, { size:"small" });
    if(port?.dataUrl) mgb.portThumbCache.set(name, port.dataUrl);
  }catch{}
  if(!await kvDb("put", "mugenchar:" + name, { def:defRel, files:entries, ignoredScripts:ignored, addedAt:Date.now() })){
    if(!skipEquip && !opts.deferSync) await mugenSyncCast();
    if(!opts.quiet) flash("The browser would not store that fighter");
    return null;
  }
  let evictedCastChanged = false;
  if(!mgb.charList.includes(name)){
    mgb.charList.push(name);
    const evicted = mgb.charList.length > 64 ? mgb.charList.slice(0, mgb.charList.length - 64) : [];
    if(evicted.length){
      mgb.charList = mgb.charList.slice(-64);
      for(const oldName of evicted){
        try{ await kvDb("del", "mugenchar:" + oldName); }catch{}
        for(let i = 0; i < 2; i++){
          if((skipEquip || i !== slot) && mgb.cast[i]?.id === oldName){
            mgb.cast[i] = Object.assign({}, MUGEN_DEFAULT_CAST[i]);
            evictedCastChanged = true;
          }
        }
      }
    }
    LS.set("ra_mgchars", mgb.charList);
  }
  if(!skipEquip){
    mgb.cast[slot] = Object.assign({}, mgb.cast[slot] || MUGEN_DEFAULT_CAST[slot], { id:name, enabled:true, pal:0 });
    mugenSaveCast();
  } else if(evictedCastChanged){
    mugenSaveCast();
  }
  if(!opts.quiet){
    if(evictedCastChanged && !opts.deferSync) await mugenSyncCast();
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    mgb.studioRefresh?.();
    const ignCount = ignored.length || (loaded.ignoredScripts ? loaded.ignoredScripts.length : 0);
    flash(`${skipEquip ? "Added Fighter" : `Fighter P${slot + 1}`}: ${name}${ignCount ? " (data-only; " + ignCount + " script ref ignored)" : ""}`);
  }
  const ignCount = ignored.length || (loaded.ignoredScripts ? loaded.ignoredScripts.length : 0);
  return { name, slot:skipEquip ? -1 : slot, ok:true, ignoredCount:ignCount };
}
async function mugenCharDelete(name){
  if(!name) return;
  await kvDb("del", "mugenchar:" + name);
  mgb.charList = mgb.charList.filter(x => x !== name);
  LS.set("ra_mgchars", mgb.charList);
  let changed = false;
  for(let i = 0; i < 2; i++){
    if(mgb.cast[i]?.id === name){
      mgb.cast[i] = Object.assign({}, MUGEN_DEFAULT_CAST[i]);
      changed = true;
    }
  }
  if(changed) mugenSaveCast();
  await mugenSyncCast();
  mgb.studioRefresh?.();
  flash("Removed fighter: " + name);
}
function mugenCharPickZip(slotIdx){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:".zip,application/zip" }); inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, slotIdx == null ? "auto" : slotIdx); }; inp.click(); }
function mugenCharPickDir(slotIdx){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true }); inp.webkitdirectory = true; inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, slotIdx == null ? "auto" : slotIdx); }; inp.click(); }
function mugenCharPickFiles(slotIdx){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:".def,.sff,.air,.act,.snd,.zip" }); inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, slotIdx == null ? "auto" : slotIdx); }; inp.click(); }
function mgMotifName(raw){
  return String(raw || "motif").replace(/[\\/:*?"<>|\0]/g, "_").replace(/\s+/g, " ").trim().slice(0, 48) || "motif";
}
async function mugenMotifAdd(files, fallbackName = "", opts = {}){
  const list = [...(files || [])];
  if(!list.length) return null;
  if(list.length === 1 && /\.zip$/i.test(list[0].name)) return mugenMotifAddZip(list[0], opts);
  const safePath = raw => {
    const s = String(raw || "").replace(/\\/g, "/").trim();
    if(!s || /\0/.test(s) || s.startsWith("/") || /^[a-z]:/i.test(s)) return null;
    const parts = s.split("/").filter(x => x && x !== ".");
    if(!parts.length || parts.includes("..")) return null;
    return parts;
  };
  const valid = [];
  for(const f of list){
    const rawRel = f._rel || f.webkitRelativePath || f.name;
    const parts = safePath(rawRel);
    if(!parts) continue;
    const relFull = parts.join("/");
    if(/\.(cns|cmd|st|st\d+)$/i.test(relFull)) continue;
    if(!/\.(def|sff|air|act|snd|fnt)$/i.test(relFull)) continue;
    const cap = /\.act$/i.test(relFull) ? 4096 : /\.(def|air)$/i.test(relFull) ? 2 * 1024 * 1024 : /\.fnt$/i.test(relFull) ? 8 * 1024 * 1024 : /\.snd$/i.test(relFull) ? 32 * 1024 * 1024 : 64 * 1024 * 1024;
    if(f.size > cap) continue;
    valid.push({ f, parts, relFull });
  }
  const prio = r => /(?:^|\/)(?:fight|system|lifebar)\.def$/i.test(r) ? 0 : /\.def$/i.test(r) ? 1 : /\.sff$/i.test(r) ? 2 : /\.air$/i.test(r) ? 3 : /\.fnt$/i.test(r) ? 4 : /\.snd$/i.test(r) ? 5 : 6;
  valid.sort((a, b) => prio(a.relFull) - prio(b.relFull) || a.parts.length - b.parts.length);
  const keep = valid.slice(0, 120);
  if(!keep.some(x => /\.def$/i.test(x.relFull)) || !keep.some(x => /\.(?:sff|fnt)$/i.test(x.relFull))){
    if(!opts.quiet) flash("That pick has no motif/screenpack in it (needs .def + .sff/.fnt)");
    return null;
  }
  const firstRoot = keep[0].parts.length > 1 ? keep[0].parts[0] : "";
  const sharedRoot = firstRoot && keep.every(x => x.parts.length > 1 && x.parts[0] === firstRoot);
  const entries = keep.map(x => ({ rel:(sharedRoot ? x.parts.slice(1) : x.parts).join("/"), blob:x.f })).sort((a, b) => a.rel.split("/").length - b.rel.split("/").length);
  let defRel = null, defDisplay = "", bestScore = -1e9;
  for(const ent of entries){
    if(!/\.def$/i.test(ent.rel)) continue;
    let txt = "";
    try{ txt = await ent.blob.text(); }catch{}
    if(/^\s*\[(?:bgdef|scenedef|fnt\s+v2)\]/im.test(txt)) continue;
    let score = 0;
    if(/(?:^|\/)(?:fight|lifebar)\.def$/i.test(ent.rel)) score += 120;
    else if(/(?:^|\/)system\.def$/i.test(ent.rel)) score += 95;
    else if(/(?:^|\/)select\.def$/i.test(ent.rel)) score += 40;
    if(/^\s*\[(?:lifebar|fightfx|powerbar|time|combo|title\s*info|vs\s*screen|select\s*info)\b/im.test(txt)) score += 80;
    if(/^\s*\[files\]/im.test(txt) && /^\s*(?:sff|spr|sprite)\s*=/im.test(txt)) score += 60;
    if(score <= 0) continue;
    score -= ent.rel.split("/").length * 10;
    if(score > bestScore){
      bestScore = score;
      defRel = ent.rel;
      const m = /^\s*(?:name|title)\s*=\s*"?([^";\r\n]+?)"?\s*(?:;.*)?$/im.exec(txt);
      defDisplay = m ? m[1].trim() : "";
    }
  }
  if(!defRel) defRel = entries.find(e => /\.def$/i.test(e.rel))?.rel || null;
  if(!defRel){ if(!opts.quiet) flash("No screenpack/motif .def found"); return null; }
  if(!mgb.lib){ await loadScript("vendor/stepgen-mugen.js"); mgb.lib = window.DayMugen; }
  const L = mgb.lib;
  if(!L || typeof L.parseMotif !== "function"){ if(!opts.quiet) flash("Motif parser unavailable"); return null; }
  const rawName = fallbackName || defDisplay || (sharedRoot ? firstRoot : "") || defRel.replace(/\.def$/i, "");
  const name = mgMotifName(rawName);
  const parsed = await L.parseMotif({ name, def:defRel, files:entries });
  if(!parsed || !parsed.ok){
    if(!opts.quiet) flash("Motif not loaded: " + ((parsed?.warnings || []).slice(-1)[0] || "invalid .def/.sff"));
    return null;
  }
  const bundledSel = entries.find(e => /(?:^|\/)select\.def$/i.test(e.rel));
  if(bundledSel && typeof L.parseSelectDef === "function"){
    try{
      const selTxt = await bundledSel.blob.text();
      const selParsed = L.parseSelectDef(selTxt);
      if(selParsed?.ok) mgb.selectRoster = Object.assign({ name:bundledSel.rel.split("/").pop() }, selParsed);
    }catch{}
  }
  if(!await kvDb("put", "mugenmotif:" + name, { def:defRel, files:entries, addedAt:Date.now() })){
    if(!opts.quiet) flash("The browser would not store that motif");
    return null;
  }
  if(!mgb.motifList.includes(name)){
    mgb.motifList.push(name);
    const evicted = mgb.motifList.length > 12 ? mgb.motifList.slice(0, mgb.motifList.length - 12) : [];
    if(evicted.length){
      mgb.motifList = mgb.motifList.slice(-12);
      for(const oldM of evicted){ try{ await kvDb("del", "mugenmotif:" + oldM); }catch{} }
    }
    LS.set("ra_mgmotiflist", mgb.motifList);
  }
  mgb.motifName = name;
  mgb.motifData = parsed;
  mgb.motifStyle = "custom";
  LS.set("ra_mgmotifname", name);
  LS.set("ra_mgmotif", "custom");
  L.setMotifData?.(parsed);
  L.setMotifStyle?.("custom");
  if(!opts.quiet){
    mgb.at = -1e9;
    if(mgb.on && typeof performance !== "undefined") mugenTick(performance.now());
    mgb.studioRefresh?.();
    flash("Motif: " + (parsed.name || name) + " (" + (parsed.spriteCount || 0) + " sprites)");
  }
  return { name, ok:true, parsed };
}
async function mugenMotifAddZip(file, opts = {}){
  if(!file) return null;
  try{
    const buf = await file.arrayBuffer();
    const { entries, rejected } = await mugenUnzipArchive(buf, { allowAct:true, allowSnd:true, allowFnt:true, maxTotalBytes:128 * 1024 * 1024, maxEntryBytes:64 * 1024 * 1024 });
    if(!entries.some(e => /\.def$/i.test(e.rel)) || !entries.some(e => /\.(?:sff|fnt)$/i.test(e.rel))){
      if(!opts.quiet) flash("No .def + .sff motif found in that .zip" + (rejected.length ? " (" + rejected[0].reason + ")" : ""));
      return null;
    }
    const zipTop = mgMotifName(file.name.replace(/\.zip$/i, ""));
    const files = entries.map(e => {
      const b = new Blob([e.bytes], { type:/\.(def|air)$/i.test(e.rel) ? "text/plain" : "application/octet-stream" });
      b.name = e.name; b._rel = e.rel.includes("/") ? e.rel : zipTop + "/" + e.rel;
      return b;
    });
    return await mugenMotifAdd(files, zipTop, opts);
  }catch(e){
    if(!opts.quiet) flash("Motif .zip import failed: " + (e?.message || "corrupt archive"));
    return null;
  }
}
function mugenMotifPickZip(){ const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:".zip,application/zip" }); inp.onchange = () => { if(inp.files.length) mugenImportDropFiles(inp.files, "auto"); }; inp.click(); }
async function mugenSelectAdd(fileOrText, labelName, opts = {}){
  if(!mgb.lib){ await loadScript("vendor/stepgen-mugen.js"); mgb.lib = window.DayMugen; }
  const L = mgb.lib;
  if(!L || typeof L.parseSelectDef !== "function") return null;
  let txt = "";
  let name = String(labelName || "select.def");
  if(typeof fileOrText === "string") txt = fileOrText;
  else if(fileOrText && typeof fileOrText.text === "function"){
    txt = await fileOrText.text();
    if(fileOrText.name) name = fileOrText.name;
  }
  const parsed = L.parseSelectDef(txt);
  if(!parsed || !parsed.ok){
    if(!opts.quiet && typeof flash === "function") flash("select.def has no [Characters] or [ExtraStages]");
    return null;
  }
  mgb.selectRoster = Object.assign({ name }, parsed);
  if(!opts.quiet){
    mgb.studioRefresh?.();
    if(typeof flash === "function") flash(`select.def loaded: ${parsed.characters.length} roster slots`);
  }
  return mgb.selectRoster;
}
function mugenSelectPickDef(){
  const inp = Object.assign(document.createElement("input"), { type:"file", accept:".def,.txt" });
  inp.onchange = () => { if(inp.files?.[0]) mugenSelectAdd(inp.files[0]); };
  inp.click();
}
async function mugenClassifyDefs(defs){
  const out = [];
  const dec = new TextDecoder();
  for(const item of (defs || [])){
    let txt = "";
    try{ txt = typeof item.text === "string" ? item.text : item.bytes ? dec.decode(item.bytes) : await item.blob.text(); }catch{}
    const rel = String(item.rel || item.name || "").replace(/\\/g, "/");
    if(/^\s*\[scenedef\]/im.test(txt)) continue;
    const dir = rel.includes("/") ? rel.split("/").slice(0, -1).join("/") : "";
    let kind = "";
    if(/(?:^|\/)select\.def$/i.test(rel) || (/^\s*\[characters\]/im.test(txt) && !/^\s*\[files\]/im.test(txt))) kind = "select";
    else if(/^\s*\[(?:bgdef|stageinfo)\]/im.test(txt)) kind = "stage";
    else if(/(?:^|\/)(?:fight|system|lifebar)\.def$/i.test(rel) || /^\s*\[(?:lifebar|fightfx|powerbar|time|combo|title\s*info|vs\s*screen|select\s*info)\b/im.test(txt)) kind = "motif";
    else if(/^\s*\[files\]/im.test(txt) && /^\s*sprite\s*=/im.test(txt)) kind = "char";
    else if(/^\s*\[files\]/im.test(txt) && /^\s*(?:sff|spr)\s*=/im.test(txt)) kind = "motif";
    if(kind) out.push({ kind, rel, dir, item, txt });
  }
  return out;
}
async function mugenImportLooseBundle(files, slotIdx = "auto", opts = {}){
  const list = [...(files || [])].filter(Boolean);
  if(!list.length) return null;
  const norm = list.map(f => ({ f, rel:String(f._rel || f.webkitRelativePath || f.name || "").replace(/\\/g, "/").replace(/^\/+/, "") }));
  const defItems = norm.filter(x => /\.def$/i.test(x.rel)).slice(0, 128).map(x => ({ rel:x.rel, blob:x.f }));
  const cls = await mugenClassifyDefs(defItems);
  const charDirs = new Map(), motifDirs = new Map(), stageDefs = [], selectDefs = [];
  for(const c of cls){
    if(c.kind === "char" && !charDirs.has(c.dir)) charDirs.set(c.dir, c);
    else if(c.kind === "motif" && !motifDirs.has(c.dir)) motifDirs.set(c.dir, c);
    else if(c.kind === "stage") stageDefs.push(c);
    else if(c.kind === "select") selectDefs.push(c);
  }
  const bucketForDir = dir => {
    if(!dir) return list;
    const prefix = dir + "/";
    return norm.filter(x => x.rel.startsWith(prefix)).map(x => x.f);
  };
  const chars = [], stages = [], motifs = [], selects = [], failed = [];
  let charEquipped = opts.charEquipped || 0;
  for(const c of selectDefs){
    const sr = await mugenSelectAdd(c.item.blob, c.rel.split("/").pop(), { quiet:true });
    if(sr) selects.push(sr.name || "select.def");
  }
  for(const [dir, c] of motifDirs){
    const mFiles = bucketForDir(dir);
    const fb = dir ? dir.split("/").pop() : "";
    const mr = await mugenMotifAdd(mFiles, fb, { quiet:true });
    if(mr?.ok) motifs.push(mr.name);
    else failed.push(c.rel);
  }
  for(const [dir, c] of charDirs){
    const cFiles = bucketForDir(dir);
    const fb = dir ? dir.split("/").pop() : "";
    const autoSlot = slotIdx === "auto" ? (charEquipped === 0 ? 0 : charEquipped === 1 ? 1 : -1) : (charEquipped === 0 ? (slotIdx === 1 ? 1 : 0) : -1);
    const skipEquip = opts.skipEquip || autoSlot < 0;
    const cr = await mugenCharAdd(cFiles, autoSlot < 0 ? 1 : autoSlot, fb, [], { quiet:true, skipEquip, deferSync:true });
    if(cr?.ok){
      chars.push(cr.name);
      charEquipped++;
    } else {
      failed.push(c.rel);
    }
    await Promise.resolve();
  }
  if(stageDefs.length){
    const stageDirs = new Set(stageDefs.map(s => s.dir));
    const stFiles = [];
    for(const x of norm){
      const xDir = x.rel.includes("/") ? x.rel.split("/").slice(0, -1).join("/") : "";
      if(!/\.(def|sff|air)$/i.test(x.rel)) continue;
      if(stageDirs.has(xDir) || [...stageDirs].some(sd => sd && x.rel.startsWith(sd + "/")) || stageDirs.has("")){
        stFiles.push(x.f);
      }
    }
    const defBlobs = stageDefs.map(s => s.item.blob);
    if(stageDefs.length > 1){
      const added = await mugenAddPack(stFiles.slice(0, 400), defBlobs, { quiet:true, deferActivate:!!opts.deferActivate });
      if(Array.isArray(added)) stages.push(...added);
    } else if(stFiles.length){
      const addedOne = await mugenAdd(stFiles, { quiet:true, deferActivate:!!opts.deferActivate });
      if(addedOne) stages.push(addedOne);
    }
  }
  if(!opts.skipSync){
    if(stages.length && !opts.deferActivate && !mgb.on) await mugenUse(stages[0]);
    await mugenSyncCast();
    mgb.at = -1e9;
    if(mgb.on && typeof performance !== "undefined") mugenTick(performance.now());
    mgb.studioRefresh?.();
  }
  const parts = [];
  if(chars.length) parts.push(`+${chars.length} Fighter${chars.length === 1 ? "" : "s"}`);
  if(stages.length) parts.push(`+${stages.length} Stage${stages.length === 1 ? "" : "s"}`);
  if(motifs.length) parts.push(`+${motifs.length} Motif${motifs.length === 1 ? "" : "s"}`);
  if(selects.length) parts.push(`+${selects.length} select.def`);
  const summary = parts.length ? `Imported ${parts.join(", ")}` : "No M.U.G.E.N. assets found";
  if(!opts.quiet){
    mugenSetImportStatus(summary, false);
    flash(summary);
  }
  return { ok:parts.length > 0, bulk:true, chars, stages, motifs, selects, failed, summary };
}
async function mugenImportDropFiles(files, slotIdx = "auto"){
  const list = [...(files || [])].filter(Boolean);
  if(!list.length) return null;
  if(list.length === 1 && /select\.def$/i.test(list[0].name || "")) return await mugenSelectAdd(list[0]);
  const zips = list.filter(f => /\.zip$/i.test(f.name || ""));
  const loose = list.filter(f => !/\.zip$/i.test(f.name || ""));

  if(zips.length === 1 && !loose.length){
    try{
      const zFile = zips[0];
      const buf = await zFile.arrayBuffer();
      const { entries } = await mugenUnzipArchive(buf, { allowAct:true, allowSnd:true, allowFnt:true, allowCnsData:true, maxTotalBytes:256 * 1024 * 1024, maxEntryBytes:128 * 1024 * 1024 });
      const cls = await mugenClassifyDefs(entries.filter(e => /\.def$/i.test(e.rel)).slice(0, 64));
      const cDirs = new Set(cls.filter(c => c.kind === "char").map(c => c.dir));
      const mDirs = new Set(cls.filter(c => c.kind === "motif").map(c => c.dir));
      const stDefs = cls.filter(c => c.kind === "stage");
      const selDefs = cls.filter(c => c.kind === "select");
      const assetCount = cDirs.size + mDirs.size + stDefs.length + (selDefs.length && cDirs.size + mDirs.size + stDefs.length === 0 ? 1 : 0);
      if(assetCount > 1){
        const zipTop = mgName(zFile.name.replace(/\.zip$/i, "")) || "Pack";
        const synth = entries.map(e => {
          const isTxt = /\.(def|air|cns|cmd)$/i.test(e.rel);
          const b = new Blob([e.bytes], { type:isTxt ? "text/plain" : "application/octet-stream" });
          b.name = e.name;
          b._rel = e.rel.includes("/") ? e.rel : zipTop + "/" + e.rel;
          return b;
        });
        return await mugenImportLooseBundle(synth, slotIdx);
      }
      const singleSlot = slotIdx === 1 ? 1 : 0;
      if(cDirs.size && !stDefs.length) return await mugenCharAddZip(zFile, singleSlot);
      if(mDirs.size && !stDefs.length) return await mugenMotifAddZip(zFile);
      if(selDefs.length && !stDefs.length && !cDirs.size && !mDirs.size){
        const se = entries.find(e => /select\.def$/i.test(e.rel));
        if(se) return await mugenSelectAdd(new TextDecoder("latin1").decode(se.bytes), se.rel);
      }
      return await mugenAddZip(zFile, false);
    }catch(e){
      flash("Import failed: " + (e?.message || "corrupt archive"));
      return null;
    }
  }

  if(zips.length >= 1){
    const chars = [], stages = [], motifs = [], selects = [], failed = [];
    let charEquipped = 0;
    const total = zips.length + (loose.length ? 1 : 0);
    for(let i = 0; i < zips.length; i++){
      const z = zips[i];
      mugenSetImportStatus(`Importing ${i + 1}/${total}: ${z.name}...`, true);
      await Promise.resolve();
      try{
        const buf = await z.arrayBuffer();
        const { entries } = await mugenUnzipArchive(buf, { allowAct:true, allowSnd:true, allowFnt:true, allowCnsData:true, maxTotalBytes:256 * 1024 * 1024, maxEntryBytes:128 * 1024 * 1024 });
        const cls = await mugenClassifyDefs(entries.filter(e => /\.def$/i.test(e.rel)).slice(0, 64));
        const cDirs = new Set(cls.filter(c => c.kind === "char").map(c => c.dir));
        const mDirs = new Set(cls.filter(c => c.kind === "motif").map(c => c.dir));
        const stDefs = cls.filter(c => c.kind === "stage");
        const selDefs = cls.filter(c => c.kind === "select");
        const count = cDirs.size + mDirs.size + stDefs.length;
        if(count > 1){
          const zipTop = mgName(z.name.replace(/\.zip$/i, "")) || "Pack";
          const synth = entries.map(e => {
            const isTxt = /\.(def|air|cns|cmd)$/i.test(e.rel);
            const b = new Blob([e.bytes], { type:isTxt ? "text/plain" : "application/octet-stream" });
            b.name = e.name;
            b._rel = e.rel.includes("/") ? e.rel : zipTop + "/" + e.rel;
            return b;
          });
          const br = await mugenImportLooseBundle(synth, slotIdx, { quiet:true, skipSync:true, deferActivate:true, charEquipped });
          if(br){
            chars.push(...br.chars); stages.push(...br.stages); motifs.push(...br.motifs); selects.push(...br.selects); failed.push(...br.failed);
            charEquipped += br.chars.length;
          }
        } else if(cDirs.size && !stDefs.length){
          const autoSlot = slotIdx === "auto" ? (charEquipped === 0 ? 0 : charEquipped === 1 ? 1 : -1) : (charEquipped === 0 ? (slotIdx === 1 ? 1 : 0) : -1);
          const skipEquip = autoSlot < 0;
          const cr = await mugenCharAddZip(z, autoSlot < 0 ? 1 : autoSlot, { quiet:true, skipEquip, deferSync:true });
          if(cr?.ok){ chars.push(cr.name); charEquipped++; }
          else failed.push(z.name);
        } else if(mDirs.size && !stDefs.length){
          const mr = await mugenMotifAddZip(z, { quiet:true });
          if(mr?.ok) motifs.push(mr.name);
          else failed.push(z.name);
        } else if(selDefs.length && !stDefs.length){
          const se = entries.find(e => /select\.def$/i.test(e.rel));
          const sr = se ? await mugenSelectAdd(new TextDecoder("latin1").decode(se.bytes), se.rel, { quiet:true }) : null;
          if(sr) selects.push(sr.name || z.name);
        } else if(stDefs.length){
          const zipTop = mgName(z.name.replace(/\.zip$/i, "")) || "Stage";
          const stFiles = entries.map(e => {
            const b = new Blob([e.bytes], { type:/\.def|\.air/i.test(e.rel) ? "text/plain" : "application/octet-stream" });
            b.name = e.name; b._rel = e.rel.includes("/") ? e.rel : zipTop + "/" + e.rel;
            return b;
          });
          const stName = await mugenAdd(stFiles, { quiet:true, deferActivate:true });
          if(stName) stages.push(...(Array.isArray(stName) ? stName : [stName]));
          else failed.push(z.name);
        } else {
          failed.push(z.name);
        }
      }catch{ failed.push(z.name); }
    }
    if(loose.length){
      mugenSetImportStatus(`Importing ${total}/${total}: loose files...`, true);
      const lr = await mugenImportLooseBundle(loose, slotIdx, { quiet:true, skipSync:true, deferActivate:true, charEquipped });
      if(lr){
        chars.push(...lr.chars); stages.push(...lr.stages); motifs.push(...lr.motifs); selects.push(...lr.selects); failed.push(...lr.failed);
      }
    }
    if(stages.length && !mgb.on) await mugenUse(stages[0]);
    await mugenSyncCast();
    mgb.at = -1e9;
    if(mgb.on && typeof performance !== "undefined") mugenTick(performance.now());
    mgb.studioRefresh?.();
    const parts = [];
    if(chars.length) parts.push(`+${chars.length} Fighter${chars.length === 1 ? "" : "s"}`);
    if(stages.length) parts.push(`+${stages.length} Stage${stages.length === 1 ? "" : "s"}`);
    if(motifs.length) parts.push(`+${motifs.length} Motif${motifs.length === 1 ? "" : "s"}`);
    if(selects.length) parts.push(`+${selects.length} select.def`);
    if(failed.length) parts.push(`${failed.length} skipped`);
    const summary = parts.length ? `Bulk Import: ${parts.join(", ")}` : "No valid M.U.G.E.N. .zips imported";
    mugenSetImportStatus(summary, false);
    flash(summary);
    return { ok:chars.length + stages.length + motifs.length + selects.length > 0, bulk:true, chars, stages, motifs, selects, failed, summary };
  }

  const defList = loose.filter(f => /\.def$/i.test(f.name || f._rel || "")).slice(0, 64).map(f => ({ rel:f._rel || f.webkitRelativePath || f.name, blob:f }));
  const cls = defList.length ? await mugenClassifyDefs(defList) : [];
  const cDirs = new Set(cls.filter(c => c.kind === "char").map(c => c.dir));
  const mDirs = new Set(cls.filter(c => c.kind === "motif").map(c => c.dir));
  const stDefs = cls.filter(c => c.kind === "stage");
  const selDefs = cls.filter(c => c.kind === "select");
  if(cDirs.size + mDirs.size + stDefs.length + selDefs.length > 1 || (stDefs.length && cDirs.size + mDirs.size + selDefs.length > 0)){
    return await mugenImportLooseBundle(loose, slotIdx);
  }
  const singleSlot = slotIdx === 1 ? 1 : 0;
  if(selDefs.length && !stDefs.length && !cDirs.size && !mDirs.size){
    const sf = loose.find(f => /select\.def$/i.test(f.name || f._rel || ""));
    if(sf) return await mugenSelectAdd(sf);
  }
  if(cDirs.size && !stDefs.length) return await mugenCharAdd(loose, singleSlot);
  if(mDirs.size && !stDefs.length) return await mugenMotifAdd(loose);
  return await mugenAdd(loose);
}
function mugenUi(){ const on = mgb.on || ph.on; $("#s_bg")?.classList.toggle("on", on); if($("#s_bg")) $("#s_bg").textContent = on ? "BG *" : "BG"; }
function mugenStudioOpen(){
  resetBonusCleanup(null);
  $("#setup .h").textContent = "M.U.G.E.N. Stage Studio";
  const curTab = ["stage", "fighters", "camera", "architect"].includes(mgb.studioTab) ? mgb.studioTab : "stage";
  const tabBtn = (id, lbl) => `<button type="button" class="mgs_tab${curTab === id ? " on" : ""}" data-tab="${id}" role="tab" aria-selected="${curTab === id ? "true" : "false"}">${lbl}</button>`;
  const panelAttr = id => `data-panel="${id}" class="mgs_panel${curTab === id ? " on" : ""}"${curTab === id ? "" : " hidden"}`;
  $("#setupBody").innerHTML = `<div id="mgs_wrap">
    <div class="mgs_hero">
      <div class="mgs_prev_wrap">
        <div class="mgs_prev_screen">
          <div class="mgs_mon_bezel">
            <span class="mgs_mon_left"><i class="mgs_live_dot" aria-hidden="true"></i><span class="mgs_badge" id="mgs_stage_pill">Stage</span></span>
            <span class="mgs_badge mgs_mono mgs_tickv" id="mgs_tickv">T0</span>
          </div>
          <div class="mgs_prev_vp${mgb.crt ? " mg-crt" : ""}">
            <canvas id="mgs_prev" width="640" height="360" class="${mgb.crt ? "mg-crt" : ""}"></canvas>
          </div>
        </div>
        <div class="mgs_dir_dock" id="mgs_director">
          <div class="mgs_row mgs_dir_primary">
            <button type="button" id="mgs_play_fight" class="mgs_play_btn" title="Jump straight into VS CPU fight (WASD/Arrows + J K L U)">▶ Play DayFight!</button>
            <button type="button" id="mgs_play_arcade" class="mgs_arcade_btn" title="Best-of-3 Arcade Ladder against your roster">Arcade Ladder</button>
            <button type="button" id="mgs_play_select" class="mgs_arcade_btn" title="Animated Arcade Character Select &amp; DayBet! Exhibition">Select / DayBet...</button>
            <button type="button" id="mgs_bulk_btn" class="mgs_bulk_btn" title="Select 1 or many character/stage .zips at once">+ Bulk Import...</button>
          </div>
          <div class="mgs_row mgs_dir_tools">
            <button type="button" id="mgs_dir_clash" title="Synchronized P1 vs P2 Clash">CLASH!</button>
            <button type="button" id="mgs_dir_flash" title="240ms Super Flash highlight">SUPER FLASH!</button>
            <button type="button" id="mgs_dir_vs" title="Preview 9000,1 VS Splash Intro Card">VS CARD</button>
            <button type="button" id="mgs_dir_swap" title="Swap P1 &amp; P2 sides">SWAP SIDES</button>
            <button type="button" id="mgs_dir_shuf" title="Shuffle stage, cast &amp; palettes">SHUFFLE MATCH</button>
            <button type="button" id="mgs_crt" class="${mgb.crt ? "on" : ""}">${mgb.crt ? "CRT Scanlines: ON" : "CRT Scanlines"}</button>
          </div>
        </div>
        <div class="mgs_prev_hint">Click P1/P2 half to react (or load stage) · Drag horizontally to pan camera</div>
      </div>
      <div class="mgs_card mgs_info_strip" id="mgs_info"></div>
    </div>

    <div id="mgs_import_stat" class="mgs_import_stat" aria-live="polite" hidden></div>
    <div class="mgs_tabs" id="mgs_tabs" role="tablist">
      ${tabBtn("stage", "Stage &amp; Match")}
      ${tabBtn("fighters", "Fighters")}
      ${tabBtn("camera", "Camera &amp; Look")}
      ${tabBtn("architect", "Architect Lab")}
    </div>

    <section ${panelAttr("stage")}>
      <div class="mgs_card">
        <div class="mgs_drop" id="mgs_drop">
          <div class="mgs_drop_txt"><b>Drop 1 or 50 M.U.G.E.N. .zips or an entire chars/stages folder here</b><span>Auto-detects Fighters (.def/.sff/.air/.act/.snd), Stages, Motifs &amp; select.def — local &amp; data-only</span></div>
          <div class="mgs_row mgs_drop_btns">
            <button type="button" id="mgs_zip">Import .zip(s)...</button>
            <button type="button" id="mgs_dir">Import Folder / Pack...</button>
            <button type="button" id="mgs_files">Pick Files (Mobile)...</button>
          </div>
        </div>
        <div class="mgs_row mgs_quickbar">
          <button type="button" id="mgs_wall">Toggle Wallpaper</button>
          <button type="button" id="mgs_step">Step Stage</button>
          <button type="button" id="mgs_milk">Back to MilkDrop</button>
        </div>
      </div>

      <div class="mgs_card">
        <div class="mgs_card_hd"><span class="mgs_title">Stage Selector</span><span class="mgs_sub">Built-in demos &amp; your imported library</span></div>
        <div class="mgs_row" id="mgs_demos"></div>
        <div class="mgs_row mgs_saved_row" id="mgs_saved"></div>
      </div>

      <div class="mgs_card mgs_vs_card">
        <div class="mgs_card_hd">
          <span class="mgs_title">Active Matchup</span>
          <span class="mgs_row" style="gap:5px">
            <button type="button" class="mgs_sm${mgb.vsIntro ? " on" : ""}" id="mgs_vs_tog" title="Show 9000,1 VS Intro Card when staging a match">VS Intro: ${mgb.vsIntro ? "ON" : "OFF"}</button>
            <button type="button" class="mgs_sm mgs_jump_fighters" id="mgs_go_fighters">Customize Fighters →</button>
          </span>
        </div>
        <div class="mgs_vs_bar" id="mgs_vs_bar">
          <div class="mgs_vs_side p1"><img id="mgs_vs_p0" class="mgs_vs_port" width="40" height="40" alt="P1 portrait" hidden><div class="mgs_vs_txt"><b id="mgs_vs_n0">P1</b><span id="mgs_vs_s0">Ready</span></div></div>
          <span class="mgs_vs_badge">VS</span>
          <div class="mgs_vs_side p2"><div class="mgs_vs_txt"><b id="mgs_vs_n1">P2</b><span id="mgs_vs_s1">Ready</span></div><img id="mgs_vs_p1" class="mgs_vs_port" width="40" height="40" alt="P2 portrait" hidden></div>
        </div>
      </div>

      <div class="mgs_card">
        <div class="mgs_card_hd"><span class="mgs_title">Scene Presets</span><span class="mgs_sub">1-click broadcast &amp; cab setups</span></div>
        <div class="mgs_row" id="mgs_presets">
          <button type="button" data-preset="arcade_vs">Arcade VS</button>
          <button type="button" data-preset="crt_cab">CRT 4:3 Cabinet</button>
          <button type="button" data-preset="music_video">Music Video</button>
          <button type="button" data-preset="architect">Stage Architect</button>
        </div>
      </div>

      <div class="mgs_card">
        <div class="mgs_card_hd"><span class="mgs_title">Fight HUD &amp; Motif Skin</span><span class="mgs_sub">Data-only system.def / fight.def overlays</span></div>
        <div class="mgs_row" id="mgs_motifs">
          <span class="mgs_row" id="mgs_motif_chips"></span>
          <button type="button" id="mgs_mzip">Import Skin/Motif .zip(s)...</button>
        </div>
        <div class="mgs_motif_prev" id="mgs_motif_prev"></div>
      </div>

      <div class="mgs_card" id="mgs_ann_card">
        <div class="mgs_card_hd"><span class="mgs_title">Announcer &amp; Local Soundbank</span><span class="mgs_sub">Motif .snd, synth voice packs, or custom WAV/MP3/OGG clips</span></div>
        <div class="mgs_row mgs_ann_row">
          <label for="mgs_ann_pack" class="mgs_sub_lbl">Pack</label>
          <select id="mgs_ann_pack"></select>
          <label for="mgs_ann_role" class="mgs_sub_lbl">Map Role</label>
          <select id="mgs_ann_role">
            <option value="auto">Auto (by filename)</option>
            <option value="round1">Round 1</option>
            <option value="fight">Fight!</option>
            <option value="ko">K.O.!</option>
            <option value="upset">Upset!</option>
            <option value="champion">Champion!</option>
          </select>
          <button type="button" id="mgs_ann_pick">Upload Clips...</button>
          <button type="button" id="mgs_ann_cap">Captions</button>
          <button type="button" id="mgs_ann_clr">Clear Custom</button>
        </div>
        <div class="mgs_row mgs_ann_tests">
          <button type="button" data-ann-test="round1">Test: Round 1</button>
          <button type="button" data-ann-test="fight">Test: Fight!</button>
          <button type="button" data-ann-test="ko">Test: K.O.!</button>
          <button type="button" data-ann-test="upset">Test: Upset!</button>
          <span class="mgs_sub" id="mgs_ann_stat">Ready</span>
        </div>
      </div>
    </section>

    <section ${panelAttr("fighters")}>
      <div class="mgs_card" id="mgs_roster_card">
        <div class="mgs_card_hd">
          <span class="mgs_title">Arcade Roster Matrix <span id="mgs_roster_badge" class="mgs_arch_badge">Built-in + Library</span></span>
          <span class="mgs_row" style="gap:5px">
            <button type="button" class="mgs_sm mgs_bulk_btn" id="mgs_cbulk" title="Import one or more fighter .zips">+ Import Fighters (.zips)</button>
            <button type="button" class="mgs_sm${mgb.rosterCursor === 0 ? " on" : ""}" id="mgs_pick_p1" title="Click roster tiles to assign Player 1">Pick P1</button>
            <button type="button" class="mgs_sm${mgb.rosterCursor === 1 ? " on" : ""}" id="mgs_pick_p2" title="Click roster tiles to assign Player 2 (or right-click)">Pick P2</button>
            <button type="button" class="mgs_sm" id="mgs_seldef_btn" title="Load a M.U.G.E.N. / Ikemen select.def roster">Import select.def...</button>
          </span>
        </div>
        <div class="mgs_roster" id="mgs_roster" role="listbox" aria-label="Arcade Fighter Roster Grid"></div>
      </div>
      <div class="mgs_card" id="mgs_cast">
        <div class="mgs_row mgs_cast_toolbar">
          <span class="mgs_title">Stage Cast</span>
          <button type="button" id="mgs_buddies" class="${mgb.buddies ? "on" : ""}" title="Show your P1 &amp; P2 M.U.G.E.N. fighters over MilkDrop, Photos, TV Mode, Sing, Piano &amp; Steps">Fighters Everywhere: ${mgb.buddies ? "ON" : "OFF"}</button>
          <button type="button" id="mgs_sfx" class="${mgb.sfx ? "on" : ""}">Fighter SFX: ${mgb.sfx ? "ON" : "OFF"}</button>
          <button type="button" id="mgs_hitboxes" class="${mgb.lib?.MG?.guides?.hitboxes ? "on" : ""}">Hitboxes: ${mgb.lib?.MG?.guides?.hitboxes ? "ON" : "OFF"}</button>
        </div>
        <div class="mgs_row mgs_cast_actions">
          <button type="button" id="mgs_czip">Import .zip Fighter...</button>
          <button type="button" id="mgs_cdir">Import Fighter Folder...</button>
          <button type="button" id="mgs_cfiles">Pick Char Files...</button>
          <button type="button" id="mgs_c_taunt">Taunt</button>
          <button type="button" id="mgs_c_win">Win</button>
          <button type="button" id="mgs_c_atk">Attack</button>
          <button type="button" id="mgs_c_reset">Reset Cast</button>
        </div>
        <div class="mgs_row" id="mgs_csaved"></div>
        <div class="mgs_cast_grid">${[0, 1].map(i => {
          const s = mgb.cast[i] || MUGEN_DEFAULT_CAST[i];
          return `<div class="mgs_slot ${i === 0 ? "mgs_p1" : "mgs_p2"}" id="mgs_slot_${i}">
            <div class="mgs_slot_hd"><b>P${i + 1}</b><button type="button" id="mgs_c${i}_on">${s.enabled ? "Visible" : "Hidden"}</button><button type="button" id="mgs_c${i}_flip">${s.flip ? "Face L" : "Face R"}</button><button type="button" id="mgs_c${i}_pal">Pal ${s.pal + 1}</button></div>
            <div class="mgs_slot_hero">
              <div class="mgs_port_box"><img id="mgs_c${i}_port" class="mgs_port" width="52" height="52" alt="P${i + 1} 9000,0 Portrait" hidden><span class="mgs_port_fb">P${i + 1}</span></div>
              <div class="mgs_port_meta">
                <div class="mgs_row"><span class="mgs_clbl">Fighter</span><select id="mgs_c${i}_pick" aria-label="P${i + 1} Fighter"></select></div>
                <div class="mgs_swatches" id="mgs_c${i}_swatches" aria-label="P${i + 1} Palette Swatches"></div>
              </div>
            </div>
            <div class="mgs_slider_row"><span class="mgs_clbl">Pos X</span><input id="mgs_c${i}_x" type="range" min="-150" max="150" step="2" value="${s.x}"><span class="mgs_val_chip" id="mgs_c${i}_xv">${s.x}px</span></div>
            <div class="mgs_slider_row"><span class="mgs_clbl">Scale</span><input id="mgs_c${i}_scale" type="range" min="50" max="200" step="5" value="${Math.round(s.scale * 100)}"><span class="mgs_val_chip" id="mgs_c${i}_scalev">${Math.round(s.scale * 100)}%</span></div>
            <div class="mgs_row mgs_pose_row"><span class="mgs_clbl">Action</span><select id="mgs_c${i}_act" aria-label="P${i + 1} Action"></select><button type="button" id="mgs_c${i}_taunt">Taunt</button><button type="button" id="mgs_c${i}_win">Win</button><button type="button" id="mgs_c${i}_atk">Atk</button></div>
            <div class="mgs_cstat" id="mgs_c${i}_stat">Data-only SFF/AIR</div>
            <div class="mgs_cmoves" id="mgs_c${i}_moves"></div>
          </div>`;
        }).join("")}</div>
      </div>
    </section>

    <section ${panelAttr("camera")}>
      <div class="mgs_card mgs_cam_card">
        <div class="mgs_card_hd"><span class="mgs_title">Camera &amp; Stage Look</span><span class="mgs_sub">Framing, sway, pan &amp; floor offset</span></div>
        <div class="mgs_row mgs_ctrl_row"><span class="mgs_lbl">Framing</span><span class="mgs_row" id="mgs_frame"></span></div>
        <div class="mgs_row mgs_ctrl_row"><span class="mgs_lbl">Vertical Offset</span><input id="mgs_voff" type="range" min="-35" max="35" step="1" value="${mgb.voff}"><span class="mgs_val_chip" id="mgs_voffv">${mgb.voff > 0 ? "+" + mgb.voff : mgb.voff}%</span><button type="button" id="mgs_vreset">Center</button></div>
        <div class="mgs_row mgs_ctrl_row"><span class="mgs_lbl">Camera Sway</span><span class="mgs_row" id="mgs_sway"></span></div>
        <div class="mgs_row mgs_ctrl_row"><span class="mgs_lbl">Manual Pan</span><input id="mgs_pan" type="range" min="-96" max="96" step="4" value="${mgb.camX == null ? 0 : mgb.camX}"><span class="mgs_val_chip" id="mgs_panv">${mgb.camX == null ? "auto" : mgb.camX + "px"}</span><button type="button" id="mgs_auto">Auto Sway</button></div>
        <div class="mgs_row mgs_ctrl_row"><span class="mgs_lbl">Stage Dim</span><input id="mgs_dim" type="range" min="25" max="115" step="5" value="${Math.round(mgb.bright * 100)}"><span class="mgs_val_chip" id="mgs_dimv">${Math.round(mgb.bright * 100)}%</span></div>
      </div>
    </section>

    <section ${panelAttr("architect")}>
      <div class="mgs_card" id="mgs_arch">
        <div class="mgs_row mgs_arch_hd">
          <span class="mgs_title">Stage Architect Lab</span>
          <span class="mgs_arch_badge">ExShadow Tools</span>
        </div>
        <div class="mgs_row mgs_ctrl_row">
          <button type="button" id="mgs_pause">Pause</button>
          <button type="button" id="mgs_stepf">+1f 1/60s</button>
          <span class="mgs_row" id="mgs_speeds">
            <button type="button" data-spd="0.25">0.25x</button>
            <button type="button" data-spd="0.5">0.5x</button>
            <button type="button" data-spd="1">1x</button>
            <button type="button" data-spd="2">2x</button>
          </span>
          <span class="mgs_lbl" style="min-width:auto">Cam Y</span>
          <input id="mgs_camy" type="range" min="-80" max="80" step="2" value="${mgb.camY || 0}">
          <span class="mgs_val_chip" id="mgs_camyv">${(mgb.camY || 0) > 0 ? "+" + (mgb.camY || 0) : (mgb.camY || 0)}px</span>
          <button type="button" id="mgs_arch_reset">Reset Inspect</button>
        </div>
        <div class="mgs_row mgs_ctrl_row">
          <button type="button" id="mgs_guides">Stage Guides: OFF</button>
          <span class="mgs_row" id="mgs_guide_opts">
            <button type="button" data-guide="floor">Floor</button>
            <button type="button" data-guide="rails">Rails</button>
            <button type="button" data-guide="axis">Axis</button>
            <button type="button" data-guide="art">Art</button>
            <button type="button" data-guide="hitboxes">Hitboxes</button>
          </span>
          <button type="button" id="mgs_all_layers">Show All Layers</button>
        </div>
      </div>
      <div class="mgs_tbl"><table id="mgs_layers"><thead><tr><th>#</th><th>Ctrl</th><th>Label</th><th>Type</th><th>Layer</th><th>Sprite/Act</th><th>Delta</th><th>Trans</th><th>Size</th><th>Status</th></tr></thead><tbody></tbody></table></div>
      <div class="mgs_def_box mgs_card">
        <div class="mgs_row" style="justify-content:space-between">
          <span class="mgs_title">Stage .def Inspector Snippet</span>
          <button type="button" id="mgs_def_copy">Copy .def Snippet</button>
        </div>
        <pre id="mgs_def"></pre>
      </div>
    </section>

    <div id="mgs_warns" class="mgs_warns"></div>
    <div class="mgs_footer"><button id="cl" type="button">Close</button></div>
  </div>`;
  let rafId = 0, alive = true, lastMotifKey = "";
  const qsa = (root, sel) => root && typeof root.querySelectorAll === "function" ? [...root.querySelectorAll(sel)] : [];
  const setStudioTab = next => {
    mgb.studioTab = ["stage", "fighters", "camera", "architect"].includes(next) ? next : "stage";
    for(const b of qsa($("#mgs_tabs"), "button[data-tab]")){
      const t = b.dataset?.tab || b.getAttribute?.("data-tab");
      const on = t === mgb.studioTab;
      b.classList?.toggle?.("on", on);
      b.setAttribute?.("aria-selected", on ? "true" : "false");
    }
    for(const p of qsa($("#mgs_wrap"), ".mgs_panel")){
      const t = p.dataset?.panel || p.getAttribute?.("data-panel");
      const on = t === mgb.studioTab;
      p.hidden = !on;
      p.classList?.toggle?.("on", on);
    }
  };
  const renderMotifs = () => {
    const chips = $("#mgs_motif_chips"), prev = $("#mgs_motif_prev");
    if(chips){
      chips.innerHTML = "";
      const builtins = [["off", "Clean Stage"], ["cps2", "CPS2 Classic"], ["cyber", "Neo Cyber"], ["broadcast", "Broadcast"]];
      for(const [id, lbl] of builtins){
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = lbl;
        b.setAttribute?.("data-motif", id);
        if(b.dataset) b.dataset.motif = id;
        b.className = mgb.motifStyle === id ? "on" : "";
        chips.append(b);
      }
      for(const mn of mgb.motifList){
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = "Motif: " + mn;
        b.setAttribute?.("data-motif-use", mn);
        if(b.dataset) b.dataset.motifUse = mn;
        b.className = (mgb.motifStyle === "custom" && mgb.motifName === mn) ? "on" : "";
        const del = document.createElement("button");
        del.type = "button";
        del.textContent = "x";
        del.title = "Remove motif " + mn;
        del.setAttribute?.("data-motif-del", mn);
        if(del.dataset) del.dataset.motifDel = mn;
        chips.append(b, del);
      }
    }
    if(prev){
      const mKey = [mgb.motifStyle, mgb.motifName, mgb.motifData ? (mgb.motifData.spriteCount + ":" + (mgb.motifData.fightFxCount || 0) + ":" + (mgb.motifData.fontCount || 0) + ":" + (mgb.motifData.previewSprites?.length || 0)) : ""].join("|");
      if(mKey !== lastMotifKey){
        lastMotifKey = mKey;
        if(mgb.motifStyle === "custom" && mgb.motifData){
          const d = mgb.motifData;
          const colors = (d.accentColors || []).map(c => `<span class="mgs_motif_dot" style="background:${mgEsc(c)}" title="${mgEsc(c)}"></span>`).join("");
          const fxPart = d.fightFxCount ? ` · ${d.fightFxCount} fx` : "";
          const fntPart = d.fontCount ? ` · ${d.fontCount} fnt` : "";
          const thumbs = (d.previewSprites || []).slice(0, 10).map(sp => {
            const src = sp.dataUrl || "";
            const sg = sp.g ?? sp.group ?? 0, sn = sp.n ?? sp.num ?? 0;
            const tag = sg + "," + sn;
            return src ? `<div class="mgs_mspr_item" title="${mgEsc(tag + (sp.w && sp.h ? " " + sp.w + "x" + sp.h : ""))}"><img src="${mgEsc(src)}" alt="${mgEsc(tag)}"><span>${mgEsc(tag)}</span></div>` : "";
          }).join("");
          prev.innerHTML = `<div class="mgs_motif_meta"><b>${mgEsc(d.name || mgb.motifName)}</b> ${d.author ? `<span>by ${mgEsc(d.author)}</span> ` : ""}<span>SFF v${d.ver || 1} · ${d.spriteCount || 0} spr · ${d.paletteCount || 0} pal${fxPart}${fntPart} · ${d.sndCount || 0} snd</span><span class="mgs_motif_dots">${colors}</span></div>${thumbs ? `<div class="mgs_mspr_grid">${thumbs}</div>` : ""}`;
        } else if(mgb.motifStyle === "off"){
          prev.innerHTML = `<div class="mgs_motif_meta"><span>Clean Stage: full-bleed stage backdrop with zero HUD bars.</span></div>`;
        } else {
          const descMap = {
            cps2:["CPS2 Classic", ["#ffd23f", "#ff3b5c", "#38b6ff"], "Gold vs Red classic arcade life bars, 99 counter & corner portraits."],
            cyber:["Neo Cyber", ["#42f5ff", "#ff4dd2", "#8b5cf6"], "Neon beveled glass HUD synced with beat energy & stage BPM pulse."],
            broadcast:["Broadcast", ["#f8fafc", "#38b6ff", "#ef4444"], "Tournament scoreboard top bar with crisp readouts & portrait badges."]
          };
          const info = descMap[mgb.motifStyle] || [mgb.motifStyle, [], ""];
          const dots = info[1].map(c => `<span class="mgs_motif_dot" style="background:${c}"></span>`).join("");
          prev.innerHTML = `<div class="mgs_motif_meta"><b>${mgEsc(info[0])}</b><span>${mgEsc(info[2])}</span><span class="mgs_motif_dots">${dots}</span></div>`;
        }
      }
    }
    const apSel = $("#mgs_ann_pack"), apStat = $("#mgs_ann_stat"), apCap = $("#mgs_ann_cap");
    if(apSel){
      mugenAnnouncerLoad();
      const a = mgb.announcer;
      const curVal = a.pack;
      apSel.innerHTML = "";
      for(const [val, lbl] of [["motif", "Motif .snd / Default"], ["arcade_hype", "Arcade Hype Synth"], ["retro_fm", "Retro FM Cabinet"]]){
        const o = document.createElement("option"); o.value = val; o.textContent = lbl; apSel.append ? apSel.append(o) : apSel.appendChild?.(o);
      }
      for(const cp of a.customPacks){
        const o = document.createElement("option"); o.value = "custom:" + cp; o.textContent = "Custom: " + cp; apSel.append ? apSel.append(o) : apSel.appendChild?.(o);
      }
      apSel.value = curVal;
      if(apCap){ apCap.textContent = "Captions: " + (a.captions ? "ON" : "OFF"); apCap.classList?.toggle?.("on", !!a.captions); }
      if(apStat) apStat.textContent = a.clips.size ? `${a.clips.size} custom clip(s) loaded (${[...a.clips.keys()].slice(0, 4).join(", ")})` : `Active: ${a.pack}`;
    }
  };
  const renderCast = (chars, gnd) => {
    const budB = $("#mgs_buddies");
    if(budB){
      budB.textContent = "Fighters Everywhere: " + (mgb.buddies ? "ON" : "OFF");
      budB.classList?.toggle?.("on", !!mgb.buddies);
    }
    const sfxB = $("#mgs_sfx");
    if(sfxB){
      sfxB.textContent = "Fighter SFX: " + (mgb.sfx ? "ON" : "OFF");
      sfxB.classList?.toggle?.("on", !!mgb.sfx);
    }
    const hbB = $("#mgs_hitboxes");
    const hbOn = !!mgb.lib?.MG?.guides?.hitboxes;
    if(hbB){
      hbB.textContent = "Hitboxes: " + (hbOn ? "ON" : "OFF");
      hbB.classList?.toggle?.("on", hbOn);
    }
    const csaved = $("#mgs_csaved");
    if(csaved){
      csaved.innerHTML = "";
      if(mgb.charList.length){
        const lbl = document.createElement("span");
        lbl.className = "mgs_sub_lbl";
        lbl.textContent = "Saved Fighters:";
        csaved.append(lbl);
        for(const n of mgb.charList){
          const p1 = document.createElement("button"); p1.type = "button"; p1.textContent = "P1: " + n;
          p1.className = mgb.cast[0]?.id === n ? "on" : "";
          p1.onclick = () => { mgb.cast[0] = Object.assign({}, mgb.cast[0] || MUGEN_DEFAULT_CAST[0], { id:n, enabled:true, pal:0 }); mugenSaveCast(); mugenSyncCast(); };
          const p2 = document.createElement("button"); p2.type = "button"; p2.textContent = "P2";
          p2.className = mgb.cast[1]?.id === n ? "on" : "";
          p2.onclick = () => { mgb.cast[1] = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1], { id:n, enabled:true, pal:0 }); mugenSaveCast(); mugenSyncCast(); };
          const del = document.createElement("button"); del.type = "button"; del.textContent = "x"; del.title = "Forget " + n;
          del.onclick = () => mugenCharDelete(n);
          csaved.append(p1, p2, del);
        }
      }
    }
    for(const i of [0, 1]){
      const cfg = mgb.cast[i] || MUGEN_DEFAULT_CAST[i];
      const cs = Array.isArray(chars) ? chars[i] : null;
      const onB = $("#mgs_c" + i + "_on"), flipB = $("#mgs_c" + i + "_flip"), palB = $("#mgs_c" + i + "_pal");
      const pick = $("#mgs_c" + i + "_pick"), actSel = $("#mgs_c" + i + "_act");
      const xIn = $("#mgs_c" + i + "_x"), xV = $("#mgs_c" + i + "_xv");
      const scIn = $("#mgs_c" + i + "_scale"), scV = $("#mgs_c" + i + "_scalev");
      const stEl = $("#mgs_c" + i + "_stat");
      const portImg = $("#mgs_c" + i + "_port"), swBox = $("#mgs_c" + i + "_swatches");
      const vsImg = $("#mgs_vs_p" + i), vsName = $("#mgs_vs_n" + i), vsSub = $("#mgs_vs_s" + i);
      if(onB){ onB.textContent = cfg.enabled ? "Visible" : "Hidden"; onB.classList?.toggle?.("on", !!cfg.enabled); }
      if(flipB){ flipB.textContent = cfg.flip ? "Face L" : "Face R"; flipB.classList?.toggle?.("on", !!cfg.flip); }
      const pTot = cs && cs.palCount ? cs.palCount : 2;
      if(palB){
        palB.textContent = `Pal ${(cfg.pal % pTot) + 1}/${pTot}`;
      }
      if(xIn) xIn.value = String(cfg.x);
      if(xV) xV.textContent = (cfg.x > 0 ? "+" : "") + cfg.x + "px";
      if(scIn) scIn.value = String(Math.round(cfg.scale * 100));
      if(scV) scV.textContent = Math.round(cfg.scale * 100) + "%";
      if(pick){
        pick.innerHTML = "";
        const opts = [
          ["", "(Off / None)"],
          ...MUGEN_DEMO_CHARS.map(d => ["demo:" + d.id, "Demo: " + d.name]),
          ...mgb.charList.map(n => [n, "Saved: " + n])
        ];
        for(const [val, text] of opts){
          const o = document.createElement("option");
          o.value = val; o.textContent = text;
          pick.append(o);
        }
        pick.value = opts.some(o => o[0] === cfg.id) ? cfg.id : MUGEN_DEFAULT_CAST[i].id;
      }
      if(actSel){
        actSel.innerHTML = "";
        const baseModes = [["auto", "Auto (Beat)"], ["idle", "Idle"], ["taunt", "Taunt"], ["win", "Win Pose"], ["attack", "Beat Attack"]];
        const actOpts = [...baseModes];
        if(cs && Array.isArray(cs.actionIds)){
          for(const aId of cs.actionIds.slice(0, 20)) actOpts.push(["action:" + aId, "Act " + aId]);
        }
        for(const [val, text] of actOpts){
          const o = document.createElement("option");
          o.value = val; o.textContent = text;
          actSel.append(o);
        }
        actSel.value = actOpts.some(o => o[0] === cfg.mode) ? cfg.mode : "auto";
      }
      const port = (cfg.enabled && cs?.ok && typeof mgb.lib?.charPortrait === "function") ? mgb.lib.charPortrait(i, { size:"small" }) : null;
      const pUrl = port?.dataUrl || "";
      if(cfg.id && pUrl && !mgb.portThumbCache.has(cfg.id)) mgb.portThumbCache.set(cfg.id, pUrl);
      const pKey = `${cfg.id || ""}:${cfg.pal || 0}:${port?.source || ""}:${pUrl.length}`;
      for(const img of [portImg, vsImg]){
        if(!img) continue;
        if(img.getAttribute?.("data-pkey") !== pKey){
          img.setAttribute?.("data-pkey", pKey);
          if(pUrl){ img.src = pUrl; img.hidden = false; }
          else { img.removeAttribute?.("src"); img.hidden = true; }
        }
        img.parentElement?.classList?.toggle?.("has_port", !!pUrl);
      }
      const dispName = cs?.name || (String(cfg.id || "").startsWith("demo:") ? (MUGEN_DEMO_CHARS.find(d => "demo:" + d.id === cfg.id)?.name || cfg.id) : (cfg.id || "Off"));
      if(vsName) vsName.textContent = `P${i + 1} · ${dispName}`;
      if(vsSub) vsSub.textContent = !cfg.enabled ? "Hidden" : cs?.ok ? `Pal ${(cfg.pal % pTot) + 1}/${pTot} · ${cs.sndCount ? cs.sndCount + " SFX" : "SFF v" + cs.ver}` : "Queued";
      if(swBox){
        const sw = (cfg.id && cs?.ok && typeof mgb.lib?.charPaletteSwatches === "function") ? mgb.lib.charPaletteSwatches(i) : [];
        const swKey = `${cfg.id || ""}:${cfg.pal || 0}:${(sw || []).join(",")}`;
        if(swBox.getAttribute?.("data-swkey") !== swKey){
          swBox.setAttribute?.("data-swkey", swKey);
          swBox.innerHTML = "";
          const activePal = cfg.pal % pTot;
          for(let pi = 0; pi < Math.min(8, sw?.length || 0); pi++){
            const sb = document.createElement("button");
            sb.type = "button";
            sb.className = "mgs_swatch" + (pi === activePal ? " on" : "");
            sb.title = `Palette ${pi + 1} (${sw[pi]})`;
            sb.setAttribute?.("aria-label", `P${i + 1} Palette ${pi + 1}`);
            sb.setAttribute?.("data-sw", String(pi));
            if(sb.dataset) sb.dataset.sw = String(pi);
            if(sb.style) sb.style.background = sw[pi];
            swBox.append(sb);
          }
        }
      }
      if(stEl){
        if(!cfg.id) stEl.textContent = "Slot off";
        else if(!cs) stEl.textContent = mgb.on ? "Loading cast..." : "Queued for next stage load";
        else if(!cs.ok) stEl.textContent = "Not drawable: " + (cs.warnings?.[0] || "error");
        else {
          const flStr = gnd ? "Floor Y " + Math.round(gnd.floorY) + "px" : "ready";
          const sndStr = cs.sndCount ? ` · ${cs.sndCount} snd` : "";
          const hbStr = cs.hasHitboxes ? ` · Clsn ${cs.clsn1Count || 0}/${cs.clsn2Count || 0}` : "";
          const cnsStr = cs.cns?.ok ? ` · HP ${cs.cns.life} ATK ${Math.round(cs.cns.attack)}% SPD ${cs.cns.walkFwd.toFixed(1)}` : "";
          const ignStr = cs.ignoredScripts?.length ? ` · ${cs.ignoredScripts.length} script ignored` : "";
          stEl.textContent = `SFF v${cs.ver} · ${cs.sprites} spr / ${cs.actions} act · Act ${cs.actNo} · ${flStr}${sndStr}${hbStr}${cnsStr}${ignStr}`;
        }
      }
      const mvBox = $("#mgs_c" + i + "_moves");
      if(mvBox){
        const cmds = (cfg.enabled && cs?.ok && Array.isArray(cs.commands)) ? cs.commands.slice(0, 6) : [];
        const mvKey = `${cfg.id || ""}:${cmds.map(c => c.name + "=" + c.notation).join(",")}`;
        if(mvBox.getAttribute?.("data-mvkey") !== mvKey){
          mvBox.setAttribute?.("data-mvkey", mvKey);
          mvBox.innerHTML = "";
          for(const c of cmds){
            const pill = document.createElement("span");
            pill.className = "mgs_cmv" + (c.tier === "hyper" ? " hyper" : c.tier === "special" ? " spec" : "");
            const b = document.createElement("b");
            b.textContent = c.name;
            pill.append(b, document.createTextNode(" " + (c.notation || "")));
            mvBox.append(pill);
          }
        }
      }
    }
    const rBox = $("#mgs_roster"), rBadge = $("#mgs_roster_badge"), p1B = $("#mgs_pick_p1"), p2B = $("#mgs_pick_p2");
    if(p1B) p1B.classList?.toggle?.("on", mgb.rosterCursor !== 1);
    if(p2B) p2B.classList?.toggle?.("on", mgb.rosterCursor === 1);
    const selChars = mgb.selectRoster?.characters || [];
    if(rBadge){
      rBadge.textContent = mgb.selectRoster
        ? `${mgb.selectRoster.name || "select.def"} · ${selChars.filter(c => !c.exclude && c.hidden !== 2).length} slots`
        : `${MUGEN_DEMO_CHARS.length + mgb.charList.length} fighters ready`;
    }
    if(rBox){
      const demoEntries = MUGEN_DEMO_CHARS.map(d => ({ id:"demo:" + d.id, label:d.name.split(" (")[0], sub:"Built-in", stage:"" }));
      const savedMap = new Map(mgb.charList.map(n => [n.toLowerCase(), n]));
      const ordered = [], seenIds = new Set();
      for(const sc of selChars){
        if(sc.exclude || sc.hidden === 2) continue;
        if(sc.isRandom || sc.hidden === 3){
          ordered.push({ id:"__random__", label:"Random", sub:sc.order ? "Ord " + sc.order : "Mystery", stage:"" });
          continue;
        }
        const matchSaved = savedMap.get(String(sc.id || "").toLowerCase());
        const targetId = matchSaved || ("demo:" + (MUGEN_DEMO_CHARS.find(d => d.id === sc.id)?.id || sc.id));
        if(seenIds.has(targetId)) continue;
        seenIds.add(targetId);
        ordered.push({ id:targetId, label:matchSaved || sc.name, sub:matchSaved ? "Library" : "select.def", stage:sc.stage || "", missing:!matchSaved && !demoEntries.some(d => d.id === targetId) });
      }
      for(const d of demoEntries){ if(!seenIds.has(d.id)){ seenIds.add(d.id); ordered.push(d); } }
      for(const n of mgb.charList){ if(!seenIds.has(n)){ seenIds.add(n); ordered.push({ id:n, label:n, sub:"Library", stage:"" }); } }
      if(!ordered.some(x => x.id === "__random__")) ordered.push({ id:"__random__", label:"Random", sub:"Shuffle", stage:"" });
      const rKey = [mgb.rosterCursor, mgb.cast[0]?.id || "", mgb.cast[1]?.id || "", mgb.selectRoster?.name || "", ordered.map(x => x.id + (mgb.portThumbCache.has(x.id) ? "*" : "")).join(",")].join("|");
      if(rBox.getAttribute?.("data-rkey") !== rKey){
        rBox.setAttribute?.("data-rkey", rKey);
        rBox.innerHTML = "";
        for(const item of ordered){
          const isP1 = !item.missing && mgb.cast[0]?.id === item.id;
          const isP2 = !item.missing && mgb.cast[1]?.id === item.id;
          const wrap = document.createElement("div");
          wrap.className = "mgs_rtile_wrap";
          const b = document.createElement("button");
          b.type = "button";
          b.className = "mgs_rtile" + (isP1 ? " p1" : "") + (isP2 ? " p2" : "") + (item.id === "__random__" ? " rnd" : "") + (item.missing ? " miss" : "");
          b.setAttribute?.("data-rid", item.id);
          if(b.dataset) b.dataset.rid = item.id;
          if(item.stage && b.dataset) b.dataset.rstage = item.stage;
          b.title = item.id === "__random__" ? "Randomly pick a loaded fighter" : `${item.label} (${item.sub})${item.missing ? " — import char .zip to unlock" : " — Click = active slot, Shift/Right-click = P2"}`;
          const pUrl = mgb.portThumbCache.get(item.id);
          const pic = document.createElement("span");
          pic.className = "mgs_rpic";
          if(pUrl){
            const im = document.createElement("img");
            im.src = pUrl; im.alt = item.label; im.width = 36; im.height = 36;
            pic.append(im);
          } else {
            pic.textContent = item.id === "__random__" ? "?" : item.label.slice(0, 2).toUpperCase();
          }
          const nm = document.createElement("span"); nm.className = "mgs_rname"; nm.textContent = item.label;
          b.append(pic, nm);
          if(isP1 || isP2){
            const tag = document.createElement("span");
            tag.className = "mgs_rbadge";
            tag.textContent = isP1 && isP2 ? "P1·P2" : isP1 ? "P1" : "P2";
            b.append(tag);
          }
          wrap.append(b);
          if(!item.missing && !String(item.id || "").startsWith("demo:") && item.id !== "__random__"){
            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "mgs_rdel";
            delBtn.textContent = "×";
            delBtn.title = "Delete imported fighter " + item.label;
            delBtn.setAttribute?.("aria-label", "Remove fighter " + item.label);
            delBtn.setAttribute?.("data-rdel", item.id);
            if(delBtn.dataset) delBtn.dataset.rdel = item.id;
            wrap.append(delBtn);
          }
          rBox.append(wrap);
        }
      }
    }
  };
  const renderTable = () => {
    const st = mgb.lib?.state?.(), layers = mgb.lib?.layers?.() || [], gnd = mgb.lib?.ground?.();
    const chars = typeof mgb.lib?.charState === "function" ? mgb.lib.charState() : null;
    const info = $("#mgs_info"), tb = $("#mgs_layers tbody"), wrn = $("#mgs_warns"), saved = $("#mgs_saved");
    if(!info || !tb) return;
    if(mgb.studioTab) setStudioTab(mgb.studioTab);
    const sInfo = st && st.stage ? st.stage : null;
    const voffStr = (mgb.voff > 0 ? "+" + mgb.voff : mgb.voff) + "%";
    const stagePill = $("#mgs_stage_pill");
    if(stagePill) stagePill.textContent = sInfo ? `${sInfo.name} · ${sInfo.W}x${sInfo.H}` : "No Active Stage";
    info.innerHTML = sInfo ? `<div class="mgs_info_row"><b>${mgEsc(sInfo.name)}</b><span class="mgs_tag">${mgb.demoId ? "DayAmp Procedural SFF v" + sInfo.ver : "User SFF v" + sInfo.ver}</span><span>${sInfo.W}x${sInfo.H} · zoff ${sInfo.zoff} · ${sInfo.sprites} spr · ${layers.length} layers</span></div>
      <div class="mgs_info_sub">Cam [${st.cam[0].toFixed(1)}, ${st.cam[1].toFixed(1)}] · Zoom ${st.view ? st.view.s.toFixed(2) + "x" : (gnd ? gnd.scale.toFixed(2) + "x" : "-")} · Framing: ${mgEsc(mgb.frame)} (${voffStr}) · Floor Y: ${gnd ? Math.round(gnd.floorY) + "px" : "-"} · Sway: ${mgEsc(mgb.sway)} · ${sInfo.warnings.length ? mgEsc(sInfo.warnings.length + " warn") : "0 clean"}</div>`
      : `<div class="mgs_info_row"><b>No M.U.G.E.N. Stage Active</b></div><div class="mgs_info_sub">Drop 1 or many .zip files or folders below, or pick a demo stage to preview live.</div>`;
    const tblWrap = $("#mgs_wrap .mgs_tbl") || tb.parentElement?.parentElement;
    const prevScrollTop = tblWrap && typeof tblWrap.scrollTop === "number" ? tblWrap.scrollTop : 0;
    tb.innerHTML = layers.map(l => {
      const rowCls = [l.hidden ? "mgs_row_hidden" : "", l.solo ? "mgs_row_solo" : ""].filter(Boolean).join(" ");
      const visCls = "mgs_lbtn" + (l.hidden ? " muted" : " on");
      const frzCls = "mgs_lbtn" + (l.frozen ? " on" : "");
      const soloCls = "mgs_lbtn" + (l.solo ? " on" : "");
      const statusStr = l.missing ? "missing" : l.decoded ? "decoded" : "lazy";
      return `<tr data-li="${l.i}"${rowCls ? ` class="${rowCls}"` : ""} tabindex="0"><td>${l.i + 1}</td><td><button type="button" class="${visCls}" data-lact="vis" data-li="${l.i}" title="${l.hidden ? "Show layer" : "Hide layer"}" aria-label="Toggle visibility layer ${l.i + 1}">👁</button><button type="button" class="${frzCls}" data-lact="frz" data-li="${l.i}" title="${l.frozen ? "Unfreeze layer" : "Freeze layer"}" aria-label="Freeze layer ${l.i + 1}">❄</button><button type="button" class="${soloCls}" data-lact="solo" data-li="${l.i}" title="${l.solo ? "Exit solo" : "Solo layer"}" aria-label="Solo layer ${l.i + 1}">S</button></td><td>${mgEsc(l.label)}</td><td>${mgEsc(l.type)}</td><td>${l.layerno}</td><td>${l.action != null ? "act " + l.action + " (" + l.frames + "f)" : mgEsc(l.sprite)}</td><td>${l.delta[0].toFixed(2)},${l.delta[1].toFixed(2)}</td><td>${mgEsc(l.trans)}</td><td>${l.size ? l.size[0] + "x" + l.size[1] : "-"}</td><td>${statusStr}</td></tr>`;
    }).join("") || `<tr><td colspan="10" style="opacity:.7">Load a demo or imported stage to inspect layers, sprites &amp; parallax deltas.</td></tr>`;
    if(tblWrap && typeof tblWrap.scrollTop === "number") tblWrap.scrollTop = prevScrollTop;
    if(wrn){
      wrn.textContent = sInfo && sInfo.warnings.length ? "Warnings: " + sInfo.warnings.slice(0, 6).join(" | ") : "";
      wrn.hidden = !(sInfo && sInfo.warnings.length);
    }
    if(saved){
      saved.innerHTML = mgb.list.length ? "<span class='mgs_sub_lbl'>Saved Stages:</span>" : "";
      for(const n of mgb.list){
        const b = document.createElement("button"); b.type = "button"; b.textContent = n;
        b.className = (mgb.on && mgb.name === n) ? "on" : "";
        b.onclick = () => bgUse("mugen", n).then(() => { if(mgb.vsIntro && mgb.on) mgb.lib?.triggerVsSplash?.(); });
        const del = document.createElement("button"); del.type = "button"; del.textContent = "x"; del.title = "Forget " + n;
        del.onclick = () => { kvDb("del", "mugen:" + n); mgb.list = mgb.list.filter(x => x !== n); LS.set("ra_mglist", mgb.list); if(mgb.name === n) bgUse("milk"); else renderTable(); };
        saved.append(b, del);
      }
    }
    const demos = $("#mgs_demos");
    if(demos){
      demos.innerHTML = "";
      for(const d of MUGEN_DEMO_STAGES){
        const b = document.createElement("button"); b.type = "button"; b.textContent = d.name; b.title = d.sub;
        b.setAttribute?.("data-demo", d.id);
        if(b.dataset) b.dataset.demo = d.id;
        b.className = (mgb.on && mgb.demoId === d.id) ? "on" : "";
        b.onclick = () => mugenUseDemo(d.id).then(() => { if(mgb.vsIntro && mgb.on) mgb.lib?.triggerVsSplash?.(); });
        demos.append(b);
      }
    }
    const fr = $("#mgs_frame");
    if(fr){
      fr.innerHTML = "";
      for(const [k, lbl] of [["center", "Center Fill"], ["fit", "Fit All"], ["ground", "Classic Floor"]]){
        const b = document.createElement("button"); b.type = "button"; b.textContent = lbl; b.dataset.frame = k;
        b.className = mgb.frame === k ? "on" : "";
        b.onclick = () => { mgb.scenePreset = ""; mgb.frame = k; LS.set("ra_mgframe", k); mugenApplyPrefs(); renderTable(); };
        fr.append(b);
      }
    }
    const sw = $("#mgs_sway");
    if(sw){
      sw.innerHTML = "";
      for(const v of ["off", "low", "normal", "high"]){
        const b = document.createElement("button"); b.type = "button"; b.textContent = v;
        b.setAttribute?.("data-sway", v);
        if(b.dataset) b.dataset.sway = v;
        b.className = mgb.sway === v ? "on" : "";
        b.onclick = () => { mgb.scenePreset = ""; mgb.sway = v; LS.set("ra_mgsway", v); mugenApplyPrefs(); renderTable(); };
        sw.append(b);
      }
    }
    const voffIn = $("#mgs_voff"), voffV = $("#mgs_voffv"), panIn = $("#mgs_pan"), panV = $("#mgs_panv"), dimIn = $("#mgs_dim"), dimV = $("#mgs_dimv");
    if(voffIn) voffIn.value = String(mgb.voff);
    if(voffV) voffV.textContent = (mgb.voff > 0 ? "+" + mgb.voff : mgb.voff) + "%";
    if(panIn) panIn.value = String(mgb.camX == null ? 0 : mgb.camX);
    if(panV) panV.textContent = mgb.camX == null ? "auto" : mgb.camX + "px";
    if(dimIn) dimIn.value = String(Math.round(mgb.bright * 100));
    if(dimV) dimV.textContent = Math.round(mgb.bright * 100) + "%";
    const crtBtn = $("#mgs_crt"), pv = $("#mgs_prev");
    if(crtBtn){
      crtBtn.classList?.toggle?.("on", !!mgb.crt);
      crtBtn.textContent = mgb.crt ? "CRT Scanlines: ON" : "CRT Scanlines";
    }
    if(pv){
      pv.classList?.toggle?.("mg-crt", !!mgb.crt);
      pv.parentElement?.classList?.toggle?.("mg-crt", !!mgb.crt);
    }
    for(const b of qsa($("#mgs_presets"), "button[data-preset]")){
      b.classList?.toggle?.("on", b.dataset?.preset === mgb.scenePreset);
    }
    const mgState = mgb.lib?.MG;
    const isPaused = !!mgState?.paused;
    const curSpd = mgState?.speed ?? 1;
    const guides = mgState?.guides || { on:false, floor:true, rails:true, axis:true, art:true, layer:true, hitboxes:false };
    const pauseB = $("#mgs_pause"), tickV = $("#mgs_tickv"), camyIn = $("#mgs_camy"), camyV = $("#mgs_camyv"), guidesB = $("#mgs_guides"), allLayB = $("#mgs_all_layers");
    if(pauseB){
      pauseB.textContent = isPaused ? "Play" : "Pause";
      pauseB.classList?.toggle?.("on", isPaused);
    }
    for(const b of qsa($("#mgs_speeds"), "button[data-spd]")){
      b.classList?.toggle?.("on", Number(b.dataset?.spd) === curSpd);
    }
    if(tickV) tickV.textContent = "T" + (st?.tick || 0) + (isPaused ? " PAUSED" : "");
    if(camyIn) camyIn.value = String(mgb.camY || 0);
    if(camyV) camyV.textContent = ((mgb.camY || 0) > 0 ? "+" : "") + (mgb.camY || 0) + "px";
    if(guidesB){
      guidesB.textContent = "Stage Guides: " + (guides.on ? "ON" : "OFF");
      guidesB.classList?.toggle?.("on", !!guides.on);
    }
    for(const b of qsa($("#mgs_guide_opts"), "button[data-guide]")){
      const gk = b.dataset?.guide;
      if(gk) b.classList?.toggle?.("on", !!guides[gk]);
    }
    if(allLayB){
      const anyFiltered = layers.some(l => l.hidden || l.frozen || l.solo);
      allLayB.classList?.toggle?.("on", anyFiltered);
    }
    const vsTogB = $("#mgs_vs_tog");
    if(vsTogB){
      vsTogB.textContent = "VS Intro: " + (mgb.vsIntro ? "ON" : "OFF");
      vsTogB.classList?.toggle?.("on", !!mgb.vsIntro);
    }
    const defPre = $("#mgs_def"), defCopy = $("#mgs_def_copy");
    const snip = mgb.lib?.defSnippet?.() || "";
    if(defPre) defPre.textContent = snip || "; Load a stage to inspect [Camera] & [StageInfo] .def values";
    if(defCopy) defCopy.disabled = !snip;
    renderMotifs();
    renderCast(chars, gnd);
  };
  mgb.studioRefresh = renderTable;
  renderTable();
  const tabsBox = $("#mgs_tabs");
  if(tabsBox){
    tabsBox.onclick = e => {
      const b = e?.target?.closest?.("button[data-tab]");
      if(!b) return;
      const t = b.dataset?.tab || b.getAttribute?.("data-tab");
      if(t) setStudioTab(t);
    };
  }
  if($("#mgs_go_fighters")) $("#mgs_go_fighters").onclick = () => setStudioTab("fighters");
  const prevCv = $("#mgs_prev");
  if(prevCv){
    let dragPid = null, startX = 0, startCamX = 0, dragged = false, suppressClickUntil = 0;
    let p1Alt = false, p2Alt = false;
    const triggerHalf = clientX => {
      if(!mgb.on){
        mugenUseDemo(MUGEN_DEMO_STAGES[0]?.id || "neon_rooftop").then(() => renderTable());
        return;
      }
      const rect = prevCv.getBoundingClientRect?.();
      const leftSide = rect && rect.width > 0 && Number.isFinite(clientX) ? (clientX - rect.left) < rect.width / 2 : true;
      if(leftSide){
        p1Alt = !p1Alt;
        const role = p1Alt ? "attack" : "taunt";
        mugenReact(role, { slot:0, ensure:true, force:true, label:role.toUpperCase() + "!" });
      } else {
        p2Alt = !p2Alt;
        const role = p2Alt ? "attack" : "taunt";
        mugenReact(role, { slot:1, ensure:true, force:true, label:role.toUpperCase() + "!" });
      }
      renderTable();
    };
    prevCv.onpointerdown = e => {
      if(e?.button && e.button !== 0) return;
      dragPid = e?.pointerId ?? 1;
      startX = Number(e?.clientX) || 0;
      startCamX = mgb.camX != null ? mgb.camX : Math.round(mgb.lib?.state?.()?.cam?.[0] || 0);
      dragged = false;
      try{ prevCv.setPointerCapture?.(dragPid); }catch{}
    };
    prevCv.onpointermove = e => {
      if(dragPid == null || (e?.pointerId != null && e.pointerId !== dragPid)) return;
      const dx = (Number(e?.clientX) || 0) - startX;
      if(!dragged && Math.abs(dx) >= 5){
        dragged = true;
        prevCv.classList?.add?.("dragging");
      }
      if(dragged){
        const rect = prevCv.getBoundingClientRect?.();
        const pw = (rect && rect.width) || 320;
        const nextCam = Math.max(-96, Math.min(96, Math.round(startCamX - (dx / Math.max(80, pw)) * 160)));
        mgb.camX = nextCam;
        const panIn = $("#mgs_pan"), panV = $("#mgs_panv");
        if(panIn) panIn.value = String(nextCam);
        if(panV) panV.textContent = nextCam + "px";
        mugenApplyPrefs();
      }
    };
    const endPrev = (e, cancel) => {
      if(dragPid == null || (e?.pointerId != null && e.pointerId !== dragPid)) return;
      try{ prevCv.releasePointerCapture?.(dragPid); }catch{}
      prevCv.classList?.remove?.("dragging");
      const wasDragged = dragged;
      dragPid = null; dragged = false;
      if(cancel || wasDragged){
        if(wasDragged){
          suppressClickUntil = Date.now() + 80;
          renderTable();
        }
        return;
      }
      suppressClickUntil = Date.now() + 80;
      triggerHalf(Number(e?.clientX));
    };
    prevCv.onpointerup = e => endPrev(e, false);
    prevCv.onpointercancel = e => endPrev(e, true);
    prevCv.onclick = e => {
      if(Date.now() < suppressClickUntil) return;
      triggerHalf(Number(e?.clientX));
    };
  }
  const presetsBox = $("#mgs_presets");
  if(presetsBox){
    presetsBox.onclick = async e => {
      const b = e?.target?.closest?.("button[data-preset]");
      if(!b) return;
      const pid = b.dataset?.preset || b.getAttribute?.("data-preset");
      if(pid){
        await mugenApplyScenePreset(pid);
        if(pid === "architect") setStudioTab("architect");
      }
    };
  }
  const motifChips = $("#mgs_motif_chips");
  if(motifChips){
    motifChips.onclick = e => {
      const bDel = e?.target?.closest?.("button[data-motif-del]");
      if(bDel){
        const nm = bDel.dataset?.motifDel || bDel.getAttribute?.("data-motif-del");
        if(nm) mugenMotifDelete(nm);
        return;
      }
      const bUse = e?.target?.closest?.("button[data-motif-use]");
      if(bUse){
        const nm = bUse.dataset?.motifUse || bUse.getAttribute?.("data-motif-use");
        if(nm) mugenUseMotif(nm);
        return;
      }
      const b = e?.target?.closest?.("button[data-motif]");
      if(b){
        const st = b.dataset?.motif || b.getAttribute?.("data-motif");
        if(st) mugenSetMotifStyle(st);
      }
    };
  }
  if($("#mgs_mzip")) $("#mgs_mzip").onclick = mugenMotifPickZip;
  if($("#mgs_ann_pack")) $("#mgs_ann_pack").onchange = e => { mugenAnnouncerSetPack(e?.target?.value || "motif"); renderMotifs(); };
  if($("#mgs_ann_cap")) $("#mgs_ann_cap").onclick = () => {
    mugenAnnouncerLoad();
    mgb.announcer.captions = !mgb.announcer.captions;
    mugenAnnouncerSavePref();
    renderMotifs();
  };
  if($("#mgs_ann_clr")) $("#mgs_ann_clr").onclick = () => { mugenAnnouncerClearCustom().then(() => renderMotifs()); };
  if($("#mgs_ann_pick")) $("#mgs_ann_pick").onclick = () => {
    const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:"audio/*,.wav,.mp3,.ogg,.opus,.m4a,.flac,.aac,.webm" });
    inp.onchange = async () => {
      const role = $("#mgs_ann_role")?.value || "auto";
      const r = await mugenAnnouncerImportFiles(inp.files, role, "studio");
      inp.value = "";
      renderMotifs();
      if(typeof flash === "function") flash(r.ok ? `Loaded ${r.imported} announcer clip(s)` : "No valid audio clips selected", !r.ok);
    };
    inp.click();
  };
  document.querySelectorAll?.("#mgs_ann_card [data-ann-test]")?.forEach?.(tb => {
    tb.onclick = () => { mugenAnnouncerTest(tb.getAttribute("data-ann-test") || "fight"); renderMotifs(); };
  });
  const wireDropTarget = (el, slotTarget = "auto") => {
    if(!el) return;
    el.ondragover = e => { e?.preventDefault?.(); e?.stopPropagation?.(); el.classList?.add?.("drag"); };
    el.ondragleave = e => { e?.preventDefault?.(); el.classList?.remove?.("drag"); };
    el.ondrop = async e => {
      e?.preventDefault?.(); e?.stopPropagation?.();
      el.classList?.remove?.("drag");
      const files = await mugenReadDropItems(e?.dataTransfer);
      if(files.length) await mugenImportDropFiles(files, slotTarget);
    };
  };
  wireDropTarget($("#mgs_drop"), "auto");
  wireDropTarget($("#mgs_roster_card"), "auto");
  if($("#mgs_bulk_btn")) $("#mgs_bulk_btn").onclick = mugenPickBulkZips;
  if($("#mgs_cbulk")) $("#mgs_cbulk").onclick = mugenPickBulkZips;
  if($("#mgs_play_fight")) $("#mgs_play_fight").onclick = () => mugenFightEnter({ vs:!!mgb.vsIntro });
  if($("#mgs_play_arcade")) $("#mgs_play_arcade").onclick = () => mugenStartArcade();
  if($("#mgs_play_select")) $("#mgs_play_select").onclick = () => mugenArcadeSelectOpen({ closeStudio:true });
  if($("#mgs_pick_p1")) $("#mgs_pick_p1").onclick = () => { mgb.rosterCursor = 0; renderTable(); };
  if($("#mgs_pick_p2")) $("#mgs_pick_p2").onclick = () => { mgb.rosterCursor = 1; renderTable(); };
  if($("#mgs_seldef_btn")) $("#mgs_seldef_btn").onclick = mugenSelectPickDef;
  const rGrid = $("#mgs_roster");
  if(rGrid){
    const pickRosterTile = async (b, slotOverride) => {
      if(!b) return;
      const rawId = b.dataset?.rid || b.getAttribute?.("data-rid");
      if(!rawId) return;
      const slot = slotOverride === 1 ? 1 : slotOverride === 0 ? 0 : (mgb.rosterCursor === 1 ? 1 : 0);
      let chosenId = rawId;
      if(rawId === "__random__"){
        const pool = [...MUGEN_DEMO_CHARS.map(d => "demo:" + d.id), ...mgb.charList];
        chosenId = pool[Math.floor(Math.random() * pool.length)] || MUGEN_DEFAULT_CAST[slot].id;
      } else if(b.classList?.contains?.("miss")){
        flash(`Import ${rawId}.zip or its folder to unlock this select.def fighter`);
        return;
      }
      mgb.cast[slot] = Object.assign({}, mgb.cast[slot] || MUGEN_DEFAULT_CAST[slot], { id:chosenId, enabled:true, pal:0 });
      mugenSaveCast();
      await mugenSyncCast();
      if(mgb.vsIntro && mgb.on) mgb.lib?.triggerVsSplash?.();
      renderTable();
    };
    rGrid.onclick = e => {
      const delTag = e?.target?.closest?.(".mgs_rdel");
      if(delTag){
        e?.stopPropagation?.();
        const delId = delTag.dataset?.rdel || delTag.getAttribute?.("data-rdel");
        if(delId) mugenCharDelete(delId);
        return;
      }
      const b = e?.target?.closest?.("button.mgs_rtile");
      if(b) pickRosterTile(b, e?.shiftKey ? 1 : null);
    };
    rGrid.oncontextmenu = e => {
      const b = e?.target?.closest?.("button.mgs_rtile");
      if(!b) return;
      e.preventDefault?.();
      pickRosterTile(b, 1);
    };
  }
  if($("#mgs_dir_clash")) $("#mgs_dir_clash").onclick = () => {
    mugenReact("clash", { ensure:true, force:true, label:"CLASH!" });
    renderTable();
  };
  if($("#mgs_dir_flash")) $("#mgs_dir_flash").onclick = () => {
    mugenClearSuperFlash();
    $("#wall")?.classList?.add?.("mgs_superflash");
    $("#mgs_prev")?.classList?.add?.("mgs_superflash");
    mgb.superFlashTimer = setTimeout(() => { mugenClearSuperFlash(); }, 240);
    mugenReact("super", { ensure:true, force:true, label:"SUPER FLASH!" });
    renderTable();
  };
  if($("#mgs_dir_vs")) $("#mgs_dir_vs").onclick = async () => {
    await mugenEnsureCast();
    mgb.lib?.triggerVsSplash?.({ force:true });
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    renderTable();
  };
  if($("#mgs_vs_tog")) $("#mgs_vs_tog").onclick = () => {
    mgb.vsIntro = !mgb.vsIntro;
    LS.set("ra_mgvs", mgb.vsIntro);
    mgb.lib?.setVsSplashEnabled?.(mgb.vsIntro);
    renderTable();
  };
  if($("#mgs_dir_swap")) $("#mgs_dir_swap").onclick = () => {
    const c0 = Object.assign({}, mgb.cast[0] || MUGEN_DEFAULT_CAST[0]);
    const c1 = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1]);
    let x0 = c1.x, x1 = c0.x;
    if(x0 === x1){
      if(x0 === 0){ x0 = -64; x1 = 64; }
      else { x0 = -c0.x; }
    }
    mgb.cast[0] = Object.assign(c0, { x:x0, flip:!c0.flip });
    mgb.cast[1] = Object.assign(c1, { x:x1, flip:!c1.flip });
    mugenSaveCast();
    mugenSyncCast();
  };
  if($("#mgs_dir_shuf")) $("#mgs_dir_shuf").onclick = async () => {
    const cat = backdropMugenCatalog();
    const curIdx = cat.findIndex(item => mgb.demoId ? item.demoId === mgb.demoId : item.key === mgb.name);
    const targetStage = cat.length ? cat[(curIdx < 0 ? 0 : (curIdx + 1) % cat.length)] : { key:"demo:neon_rooftop" };
    const charPool = [...MUGEN_DEMO_CHARS.map(d => "demo:" + d.id), ...mgb.charList];
    let p1Id = charPool[Math.floor(Math.random() * charPool.length)] || "demo:synth_striker";
    let p2Id = charPool[Math.floor(Math.random() * charPool.length)] || "demo:beat_breaker";
    if(charPool.length >= 2 && p1Id === p2Id){
      const alt = charPool.filter(x => x !== p1Id);
      p2Id = alt[Math.floor(Math.random() * alt.length)] || p2Id;
    }
    if(charPool.length === 2 && p1Id === mgb.cast[0]?.id && p2Id === mgb.cast[1]?.id){
      [p1Id, p2Id] = [p2Id, p1Id];
    }
    mgb.cast[0] = Object.assign({}, mgb.cast[0] || MUGEN_DEFAULT_CAST[0], { id:p1Id, enabled:true, pal:((mgb.cast[0]?.pal || 0) + 1) % 2 });
    mgb.cast[1] = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1], { id:p2Id, enabled:true, pal:((mgb.cast[1]?.pal || 0) + 1) % 2 });
    mugenSaveCast();
    if(!mgb.busy && (cat.length > 1 || !mgb.on)) await bgUse("mugen", targetStage.key);
    else await mugenEnsureCast();
    if(mgb.vsIntro) mgb.lib?.triggerVsSplash?.();
    mugenReact("clash", { ensure:true, force:true, label:"DREAM MATCH!" });
    renderTable();
  };
  if($("#mgs_crt")) $("#mgs_crt").onclick = () => { mgb.scenePreset = ""; mugenSetCrt(!mgb.crt); renderTable(); };
  if($("#mgs_pause")) $("#mgs_pause").onclick = () => {
    const cur = !!mgb.lib?.MG?.paused;
    mgb.lib?.setPlay?.({ paused:!cur });
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    renderTable();
  };
  if($("#mgs_stepf")) $("#mgs_stepf").onclick = () => {
    mgb.lib?.stepFrame?.(1);
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    renderTable();
  };
  const speedsBox = $("#mgs_speeds");
  if(speedsBox){
    speedsBox.onclick = e => {
      const b = e?.target?.closest?.("button[data-spd]");
      if(!b) return;
      const sp = Number(b.dataset?.spd ?? b.getAttribute?.("data-spd"));
      if(Number.isFinite(sp)){
        mgb.lib?.setPlay?.({ speed:sp });
        renderTable();
      }
    };
  }
  if($("#mgs_camy")) $("#mgs_camy").oninput = e => {
    mgb.camY = Math.round(clampNum(e.target.value, -120, 120, 0));
    if($("#mgs_camyv")) $("#mgs_camyv").textContent = (mgb.camY > 0 ? "+" : "") + mgb.camY + "px";
    mugenApplyPrefs();
    renderTable();
  };
  if($("#mgs_arch_reset")) $("#mgs_arch_reset").onclick = () => {
    mgb.camY = 0;
    if(mgb.scenePreset === "architect") mgb.scenePreset = "";
    mgb.lib?.resetInspect?.();
    mugenApplyPrefs();
    renderTable();
  };
  if($("#mgs_guides")) $("#mgs_guides").onclick = () => {
    const on = !!mgb.lib?.MG?.guides?.on;
    mgb.lib?.setGuides?.({ on:!on });
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    renderTable();
  };
  const gOptsBox = $("#mgs_guide_opts");
  if(gOptsBox){
    gOptsBox.onclick = e => {
      const b = e?.target?.closest?.("button[data-guide]");
      if(!b) return;
      const gk = b.dataset?.guide || b.getAttribute?.("data-guide");
      if(!gk) return;
      const cur = !!mgb.lib?.MG?.guides?.[gk];
      mgb.lib?.setGuides?.({ [gk]:!cur });
      mgb.at = -1e9;
      if(mgb.on) mugenTick(performance.now());
      renderTable();
    };
  }
  if($("#mgs_all_layers")) $("#mgs_all_layers").onclick = () => {
    const rows = mgb.lib?.layers?.() || [];
    mgb.lib?.soloLayer?.(-1);
    for(const r of rows) mgb.lib?.setLayer?.(r.i, { show:true, freeze:false });
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    renderTable();
  };
  const tbEl = $("#mgs_layers tbody");
  if(tbEl){
    tbEl.onclick = e => {
      const btn = e?.target?.closest?.("button[data-lact]");
      if(!btn) return;
      const idx = Number(btn.dataset?.li ?? btn.getAttribute?.("data-li"));
      const act = btn.dataset?.lact ?? btn.getAttribute?.("data-lact");
      if(!Number.isFinite(idx) || idx < 0) return;
      const curRow = (mgb.lib?.layers?.() || [])[idx];
      if(act === "vis") mgb.lib?.setLayer?.(idx, { show:!!curRow?.hidden });
      else if(act === "frz") mgb.lib?.setLayer?.(idx, { freeze:!curRow?.frozen });
      else if(act === "solo") mgb.lib?.soloLayer?.(curRow?.solo ? -1 : idx);
      mgb.at = -1e9;
      if(mgb.on) mugenTick(performance.now());
      renderTable();
    };
    tbEl.onmouseover = e => {
      const tr = e?.target?.closest?.("tr[data-li]");
      if(!tr) return;
      const idx = Number(tr.dataset?.li ?? tr.getAttribute?.("data-li"));
      if(Number.isFinite(idx) && idx >= 0){
        mgb.lib?.hoverLayer?.(idx);
        mgb.at = -1e9;
        if(mgb.on) mugenTick(performance.now());
      }
    };
    tbEl.onmouseleave = () => {
      mgb.lib?.hoverLayer?.(-1);
      mgb.at = -1e9;
      if(mgb.on) mugenTick(performance.now());
    };
    tbEl.onfocusin = e => {
      const tr = e?.target?.closest?.("tr[data-li]");
      if(!tr) return;
      const idx = Number(tr.dataset?.li ?? tr.getAttribute?.("data-li"));
      if(Number.isFinite(idx) && idx >= 0){
        mgb.lib?.hoverLayer?.(idx);
        mgb.at = -1e9;
        if(mgb.on) mugenTick(performance.now());
      }
    };
    tbEl.onfocusout = e => {
      if(e?.relatedTarget && tbEl.contains?.(e.relatedTarget)) return;
      mgb.lib?.hoverLayer?.(-1);
      mgb.at = -1e9;
      if(mgb.on) mugenTick(performance.now());
    };
  }
  if($("#mgs_def_copy")) $("#mgs_def_copy").onclick = async () => {
    const txt = mgb.lib?.defSnippet?.() || "";
    if(!txt) return;
    let ok = false;
    try{
      if(typeof navigator !== "undefined" && navigator.clipboard?.writeText){
        await navigator.clipboard.writeText(txt);
        ok = true;
      }
    }catch{}
    if(typeof flash === "function") flash(ok ? "Copied [Camera] & [StageInfo] .def snippet" : "Copy unavailable — select snippet above", !ok);
  };
  $("#mgs_zip").onclick = mugenPickZip;
  $("#mgs_dir").onclick = mugenPick;
  $("#mgs_files").onclick = mugenPickFiles;
  $("#mgs_wall").onclick = () => { setWall(!wall); renderTable(); };
  $("#mgs_step").onclick = () => { setStage(!stage); renderTable(); };
  $("#mgs_milk").onclick = () => bgUse("milk");
  $("#mgs_voff").oninput = e => { mgb.voff = Math.round(clampNum(e.target.value, -35, 35, 0)); LS.set("ra_mgvoff", mgb.voff); $("#mgs_voffv").textContent = (mgb.voff > 0 ? "+" + mgb.voff : mgb.voff) + "%"; mugenApplyPrefs(); renderTable(); };
  $("#mgs_vreset").onclick = () => { mgb.voff = 0; LS.set("ra_mgvoff", 0); $("#mgs_voff").value = 0; $("#mgs_voffv").textContent = "0%"; mugenApplyPrefs(); renderTable(); };
  $("#mgs_pan").oninput = e => { mgb.camX = +e.target.value; $("#mgs_panv").textContent = mgb.camX + "px"; mugenApplyPrefs(); renderTable(); };
  $("#mgs_auto").onclick = () => { mgb.camX = null; $("#mgs_pan").value = 0; $("#mgs_panv").textContent = "auto"; mugenApplyPrefs(); renderTable(); };
  $("#mgs_dim").oninput = e => { mgb.bright = Math.max(0.25, Math.min(1.15, +e.target.value / 100)); LS.set("ra_mgbright", mgb.bright); $("#mgs_dimv").textContent = Math.round(mgb.bright * 100) + "%"; mugenApplyPrefs(); };
  const budBtn = $("#mgs_buddies");
  if(budBtn) budBtn.onclick = () => mugenSetBuddies(!mgb.buddies);
  if($("#mgs_sfx")) $("#mgs_sfx").onclick = () => mugenSetSfx(!mgb.sfx);
  if($("#mgs_hitboxes")) $("#mgs_hitboxes").onclick = () => {
    const cur = !!mgb.lib?.MG?.guides?.hitboxes;
    mgb.lib?.setGuides?.({ hitboxes:!cur });
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    renderTable();
  };
  const cZip = $("#mgs_czip"), cDir = $("#mgs_cdir"), cFiles = $("#mgs_cfiles");
  const activeCharSlot = () => mgb.rosterCursor === 1 ? 1 : 0;
  if(cZip) cZip.onclick = () => mugenCharPickZip(activeCharSlot());
  if(cDir) cDir.onclick = () => mugenCharPickDir(activeCharSlot());
  if(cFiles) cFiles.onclick = () => mugenCharPickFiles(activeCharSlot());
  const triggerBoth = role => {
    mugenReact(role, { slot:"both", ensure:true, force:true, label:role.toUpperCase() + "!" });
    renderTable();
  };
  if($("#mgs_c_taunt")) $("#mgs_c_taunt").onclick = () => triggerBoth("taunt");
  if($("#mgs_c_win")) $("#mgs_c_win").onclick = () => triggerBoth("win");
  if($("#mgs_c_atk")) $("#mgs_c_atk").onclick = () => triggerBoth("attack");
  if($("#mgs_c_reset")) $("#mgs_c_reset").onclick = () => {
    mgb.cast = MUGEN_DEFAULT_CAST.map(s => ({ ...s }));
    mugenSaveCast();
    mugenSyncCast();
    renderTable();
  };
  const applySlotPatch = (idx, patch) => {
    mgb.cast[idx] = Object.assign({}, mgb.cast[idx] || MUGEN_DEFAULT_CAST[idx], patch);
    mugenSaveCast();
    mgb.lib?.setCharSlot?.(idx, {
      enabled:mgb.cast[idx].enabled, x:mgb.cast[idx].x, flip:mgb.cast[idx].flip,
      scale:mgb.cast[idx].scale, mode:mgb.cast[idx].mode, palIdx:mgb.cast[idx].pal
    });
    mgb.at = -1e9;
    if(mgb.on) mugenTick(performance.now());
    renderTable();
  };
  for(const i of [0, 1]){
    const onB = $("#mgs_c" + i + "_on"), pick = $("#mgs_c" + i + "_pick"), flipB = $("#mgs_c" + i + "_flip"), palB = $("#mgs_c" + i + "_pal");
    const xIn = $("#mgs_c" + i + "_x"), scIn = $("#mgs_c" + i + "_scale"), actSel = $("#mgs_c" + i + "_act");
    const tB = $("#mgs_c" + i + "_taunt"), wB = $("#mgs_c" + i + "_win"), aB = $("#mgs_c" + i + "_atk"), swBox = $("#mgs_c" + i + "_swatches");
    if(onB) onB.onclick = () => applySlotPatch(i, { enabled:!mgb.cast[i].enabled });
    if(flipB) flipB.onclick = () => applySlotPatch(i, { flip:!mgb.cast[i].flip });
    if(palB) palB.onclick = () => {
      const cs = mgb.lib?.charState?.()?.[i];
      const pTot = Math.max(1, cs && cs.palCount ? cs.palCount : 2);
      applySlotPatch(i, { pal:(mgb.cast[i].pal + 1) % pTot });
    };
    if(swBox) swBox.onclick = e => {
      const sb = e?.target?.closest?.("button[data-sw]");
      if(!sb) return;
      const swIdx = Number(sb.dataset?.sw ?? sb.getAttribute?.("data-sw"));
      if(Number.isFinite(swIdx) && swIdx >= 0) applySlotPatch(i, { pal:swIdx });
    };
    if(pick) pick.onchange = e => {
      mgb.cast[i] = Object.assign({}, mgb.cast[i] || MUGEN_DEFAULT_CAST[i], { id:String(e.target.value || ""), pal:0 });
      mugenSaveCast();
      mugenSyncCast();
    };
    if(xIn) xIn.oninput = e => applySlotPatch(i, { x:Math.round(clampNum(e.target.value, -180, 180, 0)) });
    if(scIn) scIn.oninput = e => applySlotPatch(i, { scale:Math.round(clampNum(+e.target.value / 100, 0.4, 2.5, 1) * 20) / 20 });
    if(actSel) actSel.onchange = e => applySlotPatch(i, { mode:String(e.target.value || "auto") });
    for(const [btn, role] of [[tB, "taunt"], [wB, "win"], [aB, "attack"]]){
      if(btn) btn.onclick = () => {
        mugenReact(role, { slot:i, ensure:true, force:true, label:role.toUpperCase() + "!" });
        renderTable();
      };
    }
  }
  let lastTickStr = "";
  const drawPrev = () => {
    if(!alive) return;
    const pc = $("#mgs_prev"), src = $("#mgcv");
    if(pc){
      const g = pc.getContext("2d"); g.imageSmoothingEnabled = false;
      if(mgb.on && src && src.width > 0 && src.height > 0) g.drawImage(src, 0, 0, pc.width, pc.height);
      else { g.fillStyle = "#080b16"; g.fillRect(0, 0, pc.width, pc.height); g.fillStyle = "#6e88c2"; g.font = "13px Consolas,monospace"; g.fillText("Click to load demo stage or drop any .zip / folder", Math.round(pc.width / 2 - 195), Math.round(pc.height / 2 + 4)); }
    }
    const tickEl = $("#mgs_tickv"), stNow = mgb.lib?.state?.();
    if(tickEl && stNow){
      const tv = "T" + (stNow.tick || 0) + (mgb.lib?.MG?.paused ? " PAUSED" : "");
      if(tv !== lastTickStr){ lastTickStr = tv; tickEl.textContent = tv; }
    }
    rafId = requestAnimationFrame(drawPrev);
  };
  drawPrev();
  $("#cl").onclick = () => { resetBonusCleanup(null); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); };
  resetBonusCleanup(() => { alive = false; cancelAnimationFrame(rafId); mgb.studioRefresh = null; mugenClearSuperFlash(); mgb.lib?.hoverLayer?.(-1); });
  $("#setup").classList.add("show");
}
/* ---- the backdrop: what fills the screen behind the windows (wallpaper) and behind the lanes (the step stage) ----
   MilkDrop, a MUGEN stage of your own, or photos / scrapbooks of your own. One choice, used in both places. Photos are
   picked in the browser and kept in its IndexedDB like the stages: nothing is uploaded, nothing ships. Only raster
   pictures the browser itself decodes are taken (no SVG). While a stage or the photos are up MilkDrop is not drawn. */
const PHOTO_VIDEO_MIMES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const PHOTO_ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/bmp", "video/mp4", "video/webm", "video/quicktime"]);
const PHOTO_ALLOWED_MIME_RE = /^(?:image\/(?:jpeg|png|webp|gif|avif|bmp)|video\/(?:mp4|webm|quicktime))$/i;
const PHOTO_ALLOWED_EXT_RE = /\.(?:jpe?g|png|webp|gif|avif|bmp|mp4|m4v|webm|mov)$/i;
const PHOTO_BLOCKED_RE = /\.svgz?$|svg\+xml|text\/html|javascript/i;
const PHOTO_LIMITS = {
  maxBooks: 16,
  maxPhotosPerBook: 120,
  maxImportBatch: 80,
  maxFileBytes: 30 * 1024 * 1024,
  maxBookBytes: 96 * 1024 * 1024,
  maxTotalBooksBytes: 256 * 1024 * 1024,
  maxCaptionLen: 80,
  maxBookNameLen: 40
};
const PHOTO_BOOKS_INDEX_KEY = "photobook:index";
const PHOTO_BOOK_PREFIX = "photobook:item:";
const PHOTO_DEFAULT_BOOK_ID = "default";
const PHOTO_LAYOUTS = {
  single: { id:"single", label:"Single Fullscreen", short:"Single", slots:1, desc:"Classic full-bleed backdrop" },
  polaroid: { id:"polaroid", label:"Polaroid Collage", short:"Polaroid", slots:4, desc:"Tilted instant prints with captions" },
  pinboard: { id:"pinboard", label:"Cork Pinboard", short:"Pinboard", slots:6, desc:"Scattered snapshots with thumbtacks and tape" },
  grid: { id:"grid", label:"Contact Grid", short:"Grid", slots:6, desc:"Clean editorial contact-sheet tiles" },
  filmstrip: { id:"filmstrip", label:"35mm Filmstrip", short:"Filmstrip", slots:5, desc:"Sprocket cinema filmstrip strip" }
};
const PHOTO_FX = {
  none: { id:"none", label:"Clean", short:"Clean" },
  film: { id:"film", label:"35mm Film", short:"Film" },
  vhs: { id:"vhs", label:"VHS Tape", short:"VHS" },
  crt: { id:"crt", label:"CRT Phosphor", short:"CRT" },
  duotone: { id:"duotone", label:"Neon Duotone", short:"Duotone" },
  vignette: { id:"vignette", label:"Cinema Vignette", short:"Vignette" }
};
const PHOTO_TRANSITIONS = {
  fade: { id:"fade", label:"Crossfade", short:"Fade" },
  zoom: { id:"zoom", label:"Zoom Dissolve", short:"Zoom" },
  slide: { id:"slide", label:"Slide", short:"Slide" },
  flash: { id:"flash", label:"Shutter Cut", short:"Cut" }
};
const PH_EVERY = [
  [3, "every 3 seconds", "3s"],
  [5, "every 5 seconds", "5s"],
  [8, "every 8 seconds", "8s"],
  [15, "every 15 seconds", "15s"],
  [30, "every 30 seconds", "30s"],
  [120, "every 2 minutes", "2m"],
  [0, "with each song", "Song"],
  ["beat", "on the beat", "Beat"],
  [-1, "manual only", "Manual"]
];
const PHOTO_PULSE_MODES = ["off", "subtle", "strong"];
const PHOTO_SURFACES = {
  classic: { id:"classic", label:"Classic Dark", short:"Classic" },
  linen: { id:"linen", label:"Warm Linen", short:"Linen" },
  cork: { id:"cork", label:"Sunlit Cork", short:"Cork" },
  wood: { id:"wood", label:"Oak Table", short:"Oak Wood" },
  pastel: { id:"pastel", label:"Morning Sky", short:"Morning" },
  botanical: { id:"botanical", label:"Sage Garden", short:"Sage" },
  midnight: { id:"midnight", label:"Velvet Night", short:"Velvet" },
  blur: { id:"blur", label:"Photo Ambient Blur", short:"Photo Blur" },
  milkdrop: { id:"milkdrop", label:"Live MilkDrop", short:"MilkDrop" }
};
const PHOTO_FRAMES = {
  classic: { id:"classic", label:"Classic White", short:"Classic" },
  clean: { id:"clean", label:"Borderless", short:"Borderless" },
  tape: { id:"tape", label:"Washi Tape", short:"Washi Tape" },
  gallery: { id:"gallery", label:"Gallery Mat", short:"Gallery" },
  vintage: { id:"vintage", label:"Warm Vintage", short:"Vintage" }
};
const PHOTO_LABELS = {
  smart: { id:"smart", label:"Smart (Hide IMG_###)", short:"Smart" },
  captions: { id:"captions", label:"Captions Only", short:"Captions" },
  all: { id:"all", label:"Show All Names", short:"All Names" },
  off: { id:"off", label:"Hide All", short:"Hidden" }
};
const PHOTO_MOTIONS = {
  kb: { id:"kb", label:"Ken Burns", short:"Ken Burns" },
  drift: { id:"drift", label:"Gentle Drift", short:"Drift" },
  float: { id:"float", label:"Dreamy Float", short:"Float" },
  still: { id:"still", label:"Still", short:"Still" }
};
const PHOTO_ACCENTS = {
  classic: { id:"classic", label:"Classic Pins", short:"Classic" },
  gold: { id:"gold", label:"Warm Gold", short:"Gold" },
  blush: { id:"blush", label:"Blush Pink", short:"Blush" },
  sage: { id:"sage", label:"Sage Mint", short:"Sage" },
  sky: { id:"sky", label:"Sky Blue", short:"Sky" },
  kraft: { id:"kraft", label:"Kraft Tape", short:"Kraft" }
};
const PHOTO_FOCUSES = [
  ["center", "Center", "50% 50%"],
  ["top", "Faces / Top", "50% 15%"],
  ["bottom", "Bottom", "50% 85%"],
  ["left", "Left", "18% 50%"],
  ["right", "Right", "82% 50%"]
];
const PHOTO_TITLE_POS = [
  ["off", "Off"],
  ["tl", "Top Left"],
  ["tc", "Top Center"],
  ["bl", "Bottom Left"]
];
const PHOTO_NOTE_COLORS = ["butter", "blush", "sage", "sky", "cream"];
const PHOTO_NOTE_SPOTS = [[72, 30], [28, 68], [72, 72], [28, 34], [52, 74], [74, 52]];
const photoDefaultNoteSpot = idx => PHOTO_NOTE_SPOTS[((idx % PHOTO_NOTE_SPOTS.length) + PHOTO_NOTE_SPOTS.length) % PHOTO_NOTE_SPOTS.length];
const PHOTO_STICKERS = {
  pin: { id:"pin", label:"Pushpin", short:"Pin" },
  tape: { id:"tape", label:"Washi Tape", short:"Tape" },
  star: { id:"star", label:"Gold Star", short:"Star" },
  vinyl: { id:"vinyl", label:"Mini Vinyl", short:"Vinyl" },
  cassette: { id:"cassette", label:"Cassette", short:"Tape Box" },
  heart: { id:"heart", label:"Retro Heart", short:"Heart" }
};
const PHOTO_STICKER_SPOTS = [[16, 20], [84, 22], [18, 80], [82, 78], [50, 16], [50, 84]];
const photoDefaultStickerSpot = idx => PHOTO_STICKER_SPOTS[((idx % PHOTO_STICKER_SPOTS.length) + PHOTO_STICKER_SPOTS.length) % PHOTO_STICKER_SPOTS.length];
function photoDrawSticker(g, kind, cx, cy, size = 44, rotDeg = 0){
  if(!g) return;
  const k = Object.hasOwn(PHOTO_STICKERS, kind) ? kind : "star";
  const r = Math.max(8, size * 0.5);
  const canSave = typeof g.save === "function" && typeof g.restore === "function";
  if(canSave) g.save();
  try{
    if(typeof g.translate === "function") g.translate(cx, cy);
    if(typeof g.rotate === "function" && rotDeg) g.rotate((rotDeg * Math.PI) / 180);
    if(k === "pin"){
      if(typeof g.beginPath === "function" && typeof g.arc === "function"){
        g.fillStyle = "#ff4f79"; g.strokeStyle = "#ffffff"; g.lineWidth = Math.max(1.5, r * 0.14);
        g.beginPath(); g.arc(0, -r * 0.18, r * 0.42, 0, Math.PI * 2); g.fill(); g.stroke();
        g.strokeStyle = "#d9e3f5"; g.lineWidth = Math.max(1.5, r * 0.12);
        g.beginPath(); g.moveTo?.(0, r * 0.24); g.lineTo?.(0, r * 0.85); g.stroke?.();
      }
    } else if(k === "tape"){
      const w = r * 1.75, h = r * 0.72;
      g.fillStyle = "rgba(94, 242, 255, 0.78)";
      g.fillRect?.(-w / 2, -h / 2, w, h);
      g.strokeStyle = "rgba(255, 255, 255, 0.7)";
      g.lineWidth = 1.4;
      g.strokeRect?.(-w / 2, -h / 2, w, h);
    } else if(k === "vinyl"){
      if(typeof g.beginPath === "function" && typeof g.arc === "function"){
        g.fillStyle = "#111622"; g.strokeStyle = "#94a9d6"; g.lineWidth = Math.max(1.2, r * 0.08);
        g.beginPath(); g.arc(0, 0, r * 0.86, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = "#ff4fd8"; g.beginPath(); g.arc(0, 0, r * 0.34, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffffff"; g.beginPath(); g.arc(0, 0, r * 0.11, 0, Math.PI * 2); g.fill();
      }
    } else if(k === "cassette"){
      const w = r * 1.65, h = r * 1.08;
      g.fillStyle = "#2b3759"; g.strokeStyle = "#ffffff"; g.lineWidth = Math.max(1.8, r * 0.12);
      g.fillRect?.(-w / 2, -h / 2, w, h); g.strokeRect?.(-w / 2, -h / 2, w, h);
      g.fillStyle = "#ffe066"; g.fillRect?.(-w * 0.38, -h * 0.34, w * 0.76, h * 0.32);
      if(typeof g.beginPath === "function" && typeof g.arc === "function"){
        g.fillStyle = "#ffffff";
        for(const ox of [-w * 0.22, w * 0.22]){ g.beginPath(); g.arc(ox, h * 0.18, r * 0.14, 0, Math.PI * 2); g.fill(); }
      }
    } else if(k === "heart"){
      if(typeof g.beginPath === "function" && typeof g.bezierCurveTo === "function"){
        g.fillStyle = "#ff4d7e"; g.strokeStyle = "#fff5f7"; g.lineWidth = Math.max(1.4, r * 0.1);
        g.beginPath();
        g.moveTo?.(0, r * 0.72);
        g.bezierCurveTo(-r * 1.05, r * 0.08, -r * 0.92, -r * 0.86, 0, -r * 0.28);
        g.bezierCurveTo(r * 0.92, -r * 0.86, r * 1.05, r * 0.08, 0, r * 0.72);
        g.fill?.(); g.stroke?.();
      }
    } else {
      if(typeof g.beginPath === "function"){
        g.fillStyle = "#ffd166"; g.strokeStyle = "#9c6600"; g.lineWidth = Math.max(1.4, r * 0.1);
        g.beginPath();
        for(let i = 0; i < 10; i++){
          const rad = i % 2 === 0 ? r * 0.88 : r * 0.4;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
          if(i === 0) g.moveTo?.(px, py); else g.lineTo?.(px, py);
        }
        g.closePath?.(); g.fill?.(); g.stroke?.();
      }
    }
  }finally{
    if(canSave) g.restore();
  }
}
const PHOTO_STICKER_MAX = 12;
function photoSanitizeStickers(raw){
  if(!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for(const row of raw){
    if(!row || typeof row !== "object" || Array.isArray(row)) continue;
    const kind = typeof row.kind === "string" && Object.hasOwn(PHOTO_STICKERS, row.kind) ? row.kind : "";
    if(!kind) continue;
    const rawId = typeof row.id === "string" && /^ps_[a-z0-9_]{3,36}$/.test(row.id) ? row.id : ("ps_" + (out.length + 1) + "_" + Math.floor(Math.random() * 1e5).toString(36));
    if(seen.has(rawId)) continue;
    seen.add(rawId);
    const [defX, defY] = photoDefaultStickerSpot(out.length);
    out.push({
      id: rawId,
      kind,
      x: Math.round(clampNum(row.x, 6, 94, defX) * 10) / 10,
      y: Math.round(clampNum(row.y, 8, 92, defY) * 10) / 10,
      rot: Math.round(clampNum(row.rot, -28, 28, 0) * 10) / 10,
      scale: Math.round(clampNum(row.scale, 0.7, 1.5, 1) * 100) / 100
    });
    if(out.length >= PHOTO_STICKER_MAX) break;
  }
  return out;
}
const PHOTO_VIBES = {
  family: { id:"family", label:"Family Living Room", layout:"polaroid", surface:"linen", frame:"tape", labels:"captions", motion:"drift", fx:"none", pulse:"off", every:15, accent:"gold" },
  kitchen: { id:"kitchen", label:"Kitchen Corkboard", layout:"pinboard", surface:"cork", frame:"vintage", labels:"captions", motion:"drift", fx:"none", pulse:"off", every:15, accent:"blush" },
  gallery: { id:"gallery", label:"Living Room TV", layout:"grid", surface:"blur", frame:"clean", labels:"captions", motion:"kb", fx:"none", pulse:"off", every:30, accent:"classic" },
  morning: { id:"morning", label:"Cozy Morning", layout:"polaroid", surface:"pastel", frame:"classic", labels:"off", motion:"float", fx:"none", pulse:"off", every:15, accent:"sky" },
  retro97: { id:"retro97", label:"Retro '97 Tape", layout:"filmstrip", surface:"classic", frame:"classic", labels:"all", motion:"kb", fx:"film", pulse:"subtle", every:8, accent:"classic" },
  milkdrop: { id:"milkdrop", label:"MilkDrop Lounge", layout:"polaroid", surface:"milkdrop", frame:"gallery", labels:"captions", motion:"float", fx:"none", pulse:"subtle", every:15, accent:"sky" }
};
const PHOTO_FILENAME_RE = /^(?:img|pxl|dsc|dscn|dscf|dcim|mvimg|vid|wp|win|sam|cam|photo|image|pic|pict|scan|screenshot|screen[_ -]?shot|capture|snap|whatsapp|signal|fb_img|rimg|dji|gopr|gx\d|c360|b612|p\d{6,})(?:[_\-\s\d]|$)/i;
const PHOTO_DATENAME_RE = /^\d{4}[-_]?\d{2}[-_]?\d{2}(?:[_\-\sT]\d{2,6})?/;
const PHOTO_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
const PHOTO_HEXNAME_RE = /^(?:[0-9a-f]{12,}|\d{6,})$/i;

const photoSanitizeLayout = v => (typeof v === "string" && Object.hasOwn(PHOTO_LAYOUTS, v) ? v : "single");
const photoSanitizeFx = v => (typeof v === "string" && Object.hasOwn(PHOTO_FX, v) ? v : "none");
const photoSanitizeTrans = v => (typeof v === "string" && Object.hasOwn(PHOTO_TRANSITIONS, v) ? v : "fade");
const photoSanitizeEvery = v => (typeof v !== "boolean" && PH_EVERY.some(e => e[0] === v) ? v : 30);
const photoSanitizePulse = v => (typeof v === "string" && PHOTO_PULSE_MODES.includes(v) ? v : "subtle");
const photoSanitizeSurface = v => (typeof v === "string" && Object.hasOwn(PHOTO_SURFACES, v) ? v : "classic");
const photoSanitizeFrame = v => (typeof v === "string" && Object.hasOwn(PHOTO_FRAMES, v) ? v : "classic");
const photoSanitizeLabels = v => (typeof v === "string" && Object.hasOwn(PHOTO_LABELS, v) ? v : "smart");
const photoSanitizeMotion = (v, kbFallback = true) => (typeof v === "string" && Object.hasOwn(PHOTO_MOTIONS, v) ? v : (kbFallback ? "kb" : "still"));
const photoSanitizeAccent = v => (typeof v === "string" && Object.hasOwn(PHOTO_ACCENTS, v) ? v : "classic");
const photoSanitizeFocus = v => (typeof v === "string" && PHOTO_FOCUSES.some(f => f[0] === v) ? v : "center");
const photoSanitizeTitlePos = v => (typeof v === "string" && PHOTO_TITLE_POS.some(p => p[0] === v) ? v : "off");
const photoSanitizeNoteColor = v => (typeof v === "string" && PHOTO_NOTE_COLORS.includes(v) ? v : "butter");
const photoSanitizeCaption = v => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, PHOTO_LIMITS.maxCaptionLen);
const photoSanitizeDate = v => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 28);
const photoSanitizeTitle = v => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 50);
function photoLooksLikeFilename(name){
  const s = String(name || "").trim();
  if(!s) return true;
  return PHOTO_FILENAME_RE.test(s) || PHOTO_DATENAME_RE.test(s) || PHOTO_UUID_RE.test(s) || PHOTO_HEXNAME_RE.test(s);
}
function photoSanitizeNotes(raw){
  if(!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for(const row of raw){
    if(!row || typeof row !== "object" || Array.isArray(row)) continue;
    const text = String(row.text ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
    if(!text) continue;
    const rawId = typeof row.id === "string" && /^pn_[a-z0-9_]{3,36}$/.test(row.id) ? row.id : ("pn_" + (out.length + 1) + "_" + Math.floor(Math.random() * 1e5).toString(36));
    if(seen.has(rawId)) continue;
    seen.add(rawId);
    const [defX, defY] = photoDefaultNoteSpot(out.length);
    out.push({
      id: rawId,
      text,
      color: photoSanitizeNoteColor(row.color),
      x: Math.round(clampNum(row.x, 8, 92, defX) * 10) / 10,
      y: Math.round(clampNum(row.y, 10, 90, defY) * 10) / 10,
      rot: Math.round(clampNum(row.rot, -18, 18, ((out.length % 2 ? 1 : -1) * 3)) * 10) / 10
    });
    if(out.length >= 6) break;
  }
  return out;
}
function photoSanitizeBookName(v){
  const s = String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, PHOTO_LIMITS.maxBookNameLen);
  if(!s || s === "__proto__" || s === "constructor" || s === "prototype") return "";
  return s;
}
function photoSanitizeBookId(v){
  if(v === PHOTO_DEFAULT_BOOK_ID) return PHOTO_DEFAULT_BOOK_ID;
  return (typeof v === "string" && /^pb_[a-z0-9_]{4,40}$/.test(v)) ? v : PHOTO_DEFAULT_BOOK_ID;
}
function photoSanitizeBookIndex(raw){
  if(!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for(const row of raw){
    if(!row || typeof row !== "object" || Array.isArray(row)) continue;
    const id = photoSanitizeBookId(row.id);
    if(id === PHOTO_DEFAULT_BOOK_ID || seen.has(id)) continue;
    const name = photoSanitizeBookName(row.name);
    if(!name) continue;
    const count = Number.isFinite(row.count) && row.count >= 0 ? Math.min(PHOTO_LIMITS.maxPhotosPerBook, Math.trunc(row.count)) : 0;
    const bytes = Number.isFinite(row.bytes) && row.bytes >= 0 && row.bytes <= PHOTO_LIMITS.maxBookBytes ? Math.trunc(row.bytes) : 0;
    const kb = typeof row.kenBurns === "boolean" ? row.kenBurns : true;
    seen.add(id);
    out.push({
      id,
      name,
      count,
      bytes,
      layout: photoSanitizeLayout(row.layout),
      fx: photoSanitizeFx(row.fx),
      trans: photoSanitizeTrans(row.trans),
      every: photoSanitizeEvery(row.every),
      pulse: photoSanitizePulse(row.pulse),
      kenBurns: kb,
      surface: photoSanitizeSurface(row.surface),
      frame: photoSanitizeFrame(row.frame),
      labels: photoSanitizeLabels(row.labels),
      motion: photoSanitizeMotion(row.motion, kb),
      accent: photoSanitizeAccent(row.accent),
      title: photoSanitizeTitle(row.title),
      titlePos: photoSanitizeTitlePos(row.titlePos),
      updatedAt: Number.isFinite(row.updatedAt) ? Math.max(0, Math.trunc(row.updatedAt)) : 0
    });
    if(out.length >= PHOTO_LIMITS.maxBooks) break;
  }
  return out;
}
function photoNormalizeMime(mime){
  const m = String(mime || "").trim().toLowerCase();
  if(m === "image/jpg") return "image/jpeg";
  if(m === "video/x-m4v") return "video/mp4";
  return m;
}
function photoIsVideoMime(mime){
  return PHOTO_VIDEO_MIMES.has(photoNormalizeMime(mime));
}
function photoIsGifMime(mime){
  return photoNormalizeMime(mime) === "image/gif";
}
function photoMediaKind(mime, name){
  const norm = photoNormalizeMime(mime);
  if(PHOTO_VIDEO_MIMES.has(norm) || /\.(?:mp4|m4v|webm|mov)$/i.test(String(name || ""))) return "video";
  if(norm === "image/gif" || /\.gif$/i.test(String(name || ""))) return "gif";
  return "image";
}
function photoIsVideoMeta(meta, url){
  if(meta?.kind === "video" || photoIsVideoMime(meta?.mime)) return true;
  if(!meta?.kind && typeof url === "string" && /^data:video\//i.test(url)) return true;
  return false;
}
function photoFormatDur(sec){
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function photoIsAllowedFile(file){
  if(!file || typeof file !== "object") return false;
  if(!Number.isFinite(file.size) || file.size <= 0 || file.size > PHOTO_LIMITS.maxFileBytes) return false;
  const mime = photoNormalizeMime(file.type);
  const name = typeof file.name === "string" ? file.name.trim() : "";
  if(PHOTO_BLOCKED_RE.test(mime) || PHOTO_BLOCKED_RE.test(name)) return false;
  if(mime && (!PHOTO_ALLOWED_MIMES.has(mime) || !PHOTO_ALLOWED_MIME_RE.test(mime))) return false;
  if(name && /\.[a-z0-9]{1,10}$/i.test(name) && !PHOTO_ALLOWED_EXT_RE.test(name)) return false;
  return true;
}
function photoIsSafeStoredBlob(file){
  if(!(file instanceof Blob)) return false;
  if(!Number.isFinite(file.size) || file.size <= 0 || file.size > PHOTO_LIMITS.maxFileBytes) return false;
  const mime = photoNormalizeMime(file.type);
  const name = typeof file.name === "string" ? file.name.trim() : "";
  if(PHOTO_BLOCKED_RE.test(mime) || PHOTO_BLOCKED_RE.test(name)) return false;
  return PHOTO_ALLOWED_MIMES.has(mime) && PHOTO_ALLOWED_MIME_RE.test(mime);
}
function photoFilterStoredFiles(rawFiles, rawMeta){
  const files = [], metaRaw = [], mArr = Array.isArray(rawMeta) ? rawMeta : [];
  const src = Array.isArray(rawFiles) ? rawFiles : [];
  for(let i = 0; i < src.length; i++){
    const b = src[i];
    if(!photoIsSafeStoredBlob(b)) continue;
    files.push(b);
    metaRaw.push(mArr[i]);
  }
  return { files, meta: photoBuildMetaList(files, metaRaw) };
}
const PHOTO_EXT_BY_MIME = { "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "image/gif":"gif", "image/avif":"avif", "image/bmp":"bmp", "video/mp4":"mp4", "video/webm":"webm", "video/quicktime":"mov" };
function photoSniffMime(u8){
  if(!(u8 instanceof Uint8Array) || u8.length < 2) return "";
  const head = new TextDecoder("latin1").decode(u8.subarray(0, Math.min(512, u8.length))).trimStart().toLowerCase();
  if(/^(<svg|<\?xml|<!doctype|<html|<script)/.test(head) || head.includes("<svg")) return "";
  if(u8.length >= 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return "image/jpeg";
  if(u8.length >= 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47
    && u8[4] === 0x0d && u8[5] === 0x0a && u8[6] === 0x1a && u8[7] === 0x0a) return "image/png";
  if(u8.length >= 6){
    const g = String.fromCharCode(u8[0], u8[1], u8[2], u8[3], u8[4], u8[5]);
    if(g === "GIF87a" || g === "GIF89a") return "image/gif";
  }
  if(u8[0] === 0x42 && u8[1] === 0x4d) return "image/bmp";
  if(u8.length >= 12 && String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) === "RIFF"
    && String.fromCharCode(u8[8], u8[9], u8[10], u8[11]) === "WEBP") return "image/webp";
  if(u8.length >= 12 && u8[0] === 0x1a && u8[1] === 0x45 && u8[2] === 0xdf && u8[3] === 0xa3){
    const ebml = new TextDecoder("latin1").decode(u8.subarray(4, Math.min(64, u8.length))).toLowerCase();
    if(ebml.includes("webm")) return "video/webm";
    return "";
  }
  if(u8.length >= 12 && String.fromCharCode(u8[4], u8[5], u8[6], u8[7]) === "ftyp"){
    const brands = new TextDecoder("latin1").decode(u8.subarray(8, Math.min(64, u8.length))).toLowerCase();
    if(/(?:heic|heix|hevc|hevx|heif)/.test(brands)) return "";
    if(/^(?:avif|avis|mif1|msf1)/.test(brands) || /(?:avif|avis)/.test(brands)) return "image/avif";
    if(/qt {2}/.test(brands)) return "video/quicktime";
    if(/(?:isom|iso2|iso3|iso4|iso5|iso6|mp41|mp42|avc1|mp4v|m4v |f4v |dash|msnv)/.test(brands)) return "video/mp4";
  }
  return "";
}
function photoIsHeicFile(file, u8){
  const mime = String(file?.type || "").trim().toLowerCase();
  const name = typeof file?.name === "string" ? file.name.trim() : "";
  if(/^image\/hei[cf]$/i.test(mime) || /\.(?:heic|heif)$/i.test(name)) return true;
  if(u8 instanceof Uint8Array && u8.length >= 12 && String.fromCharCode(u8[4], u8[5], u8[6], u8[7]) === "ftyp"){
    const brands = new TextDecoder("latin1").decode(u8.subarray(8, Math.min(64, u8.length))).toLowerCase();
    if(/(?:heic|heix|hevc|hevx|heif)/.test(brands)) return true;
  }
  return false;
}
function photoMagicMatches(u8, mime){
  const norm = photoNormalizeMime(mime);
  if(!norm) return false;
  return photoSniffMime(u8) === norm;
}
function photoProbePlayableVideo(file, mime){
  if(!photoIsVideoMime(mime)) return Promise.resolve({ ok:true, dur:0 });
  if(typeof document === "undefined" || typeof document.createElement !== "function" || typeof URL?.createObjectURL !== "function"){
    return Promise.resolve({ ok:true, dur:0 });
  }
  const v = document.createElement("video");
  if(!v || typeof v.canPlayType !== "function" || typeof v.load !== "function") return Promise.resolve({ ok:true, dur:0 });
  const can = v.canPlayType(mime) || (mime === "video/quicktime" ? v.canPlayType("video/mp4") : "");
  if(!can) return Promise.resolve({ ok:false, reason:"codec" });
  return new Promise(resolve => {
    let done = false, objUrl = "";
    const cleanup = res => {
      if(done) return;
      done = true;
      clearTimeout(tmr);
      v.onloadedmetadata = null;
      v.onerror = null;
      try{ v.pause?.(); v.removeAttribute?.("src"); v.load?.(); }catch{}
      if(objUrl) try{ URL.revokeObjectURL(objUrl); }catch{}
      resolve(res);
    };
    const tmr = setTimeout(() => cleanup({ ok:false, reason:"codec" }), 2200);
    v.muted = true;
    v.playsInline = true;
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      const vw = v.videoWidth || 0, vh = v.videoHeight || 0;
      if(vw <= 0 || vh <= 0) return cleanup({ ok:false, reason:"codec" });
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration * 10) / 10 : 0;
      cleanup({ ok:true, dur });
    };
    v.onerror = () => cleanup({ ok:false, reason:"codec" });
    try{
      objUrl = URL.createObjectURL(file);
      v.src = objUrl;
    }catch{
      cleanup({ ok:false, reason:"codec" });
    }
  });
}
async function photoPrepareUpload(file){
  if(!file || typeof file !== "object") return { ok:false, reason:"invalid" };
  const rawMime = photoNormalizeMime(file.type);
  const name = typeof file.name === "string" ? file.name.trim() : "";
  let u8 = null;
  try{
    const slice = typeof file.slice === "function" ? file.slice(0, 512) : file;
    if(typeof slice?.arrayBuffer === "function"){
      u8 = new Uint8Array(await slice.arrayBuffer());
    }
  }catch{
    return { ok:false, reason:"read" };
  }
  if(photoIsHeicFile(file, u8)) return { ok:false, reason:"heic" };
  if(Number.isFinite(file.size) && file.size > PHOTO_LIMITS.maxFileBytes) return { ok:false, reason:"too_large" };
  if(!photoIsAllowedFile(file) || !u8) return { ok:false, reason:"invalid" };
  const sniffed = photoSniffMime(u8);
  if(!sniffed) return { ok:false, reason:"magic" };
  const qtMp4Pair = (rawMime === "video/quicktime" && sniffed === "video/mp4") || (rawMime === "video/mp4" && sniffed === "video/quicktime");
  if(rawMime && sniffed !== rawMime && !qtMp4Pair) return { ok:false, reason:"mismatch" };
  let out = file;
  if(!rawMime || String(file.type || "").trim().toLowerCase() === "image/jpg" || rawMime === "video/x-m4v" || qtMp4Pair){
    const ext = PHOTO_EXT_BY_MIME[sniffed] || "jpg";
    const safeName = name || ("clip." + ext);
    if(typeof File === "function"){
      try{ out = new File([file], safeName, { type:sniffed }); }catch{}
    } else if(typeof Blob === "function" && !(file instanceof Blob)){
      try{ out = Object.assign(new Blob([file], { type:sniffed }), { name:safeName }); }catch{}
    }
  }
  let dur = 0;
  if(photoIsVideoMime(sniffed)){
    const probe = await photoProbePlayableVideo(out, sniffed);
    if(!probe.ok) return { ok:false, reason:probe.reason || "codec" };
    dur = probe.dur || 0;
  }
  return { ok:true, file:out, mime:sniffed, dur };
}
async function photoValidateBlob(file){
  const res = await photoPrepareUpload(file);
  return !!res.ok;
}

const rawPhEvery = LS.get("ra_phevery");
const rawPhKb = LS.get("ra_phkb");
const rawPhShuf = LS.get("ra_phshuf");
const rawPhMotion = LS.get("ra_phmotion");
const phInitKb = typeof rawPhKb === "boolean" ? rawPhKb : true;
const ph = {
  on: false,
  urls: [],
  meta: [],
  i: -1,
  flip: 0,
  kbFlip: 0,
  at: 0,
  track: null,
  loaded: false,
  loadSeq: 0,
  seq: 0,
  every: photoSanitizeEvery(rawPhEvery),
  n: Math.max(0, Math.min(200, Math.round(clampNum(LS.get("ra_phn"), 0, 200, 0)))),
  layout: photoSanitizeLayout(LS.get("ra_phlayout")),
  fx: photoSanitizeFx(LS.get("ra_phfx")),
  trans: photoSanitizeTrans(LS.get("ra_phtrans")),
  pulse: photoSanitizePulse(LS.get("ra_phpulse")),
  kenBurns: phInitKb,
  surface: photoSanitizeSurface(LS.get("ra_phsurface")),
  frame: photoSanitizeFrame(LS.get("ra_phframe")),
  labels: photoSanitizeLabels(LS.get("ra_phlabels")),
  motion: photoSanitizeMotion(rawPhMotion, phInitKb),
  accent: photoSanitizeAccent(LS.get("ra_phaccent")),
  title: photoSanitizeTitle(LS.get("ra_phtitle") || ""),
  titlePos: photoSanitizeTitlePos(LS.get("ra_phtitlepos")),
  notes: [],
  stickers: [],
  arrange: false,
  selectedIdx: -1,
  selectedNoteId: "",
  selectedStickerId: "",
  simsOpen: false,
  exportFmt: "landscape",
  topZ: 12,
  bright: Math.round(clampNum(LS.get("ra_phbright"), 0.3, 1.2, 1.0) * 20) / 20,
  shuffle: typeof rawPhShuf === "boolean" ? rawPhShuf : false,
  motionPaused: !!LS.get("ra_phvidpause"),
  posters: new Map(),
  milkPrevAt: 0,
  bookId: photoSanitizeBookId(LS.get("ra_phbook")),
  books: [],
  beatAvg: 0,
  beatLastAt: 0,
  beatCount: 0,
  pulseVal: 0,
  lastPulseCss: "",
  lastDir: 1,
  studioRefresh: null
};

let photoBookOpLock = Promise.resolve();
let photoPersistTimer = 0;
let photoLastSwipeAt = 0;
const photoBookLocked = fn => {
  const next = photoBookOpLock.then(fn, fn);
  photoBookOpLock = next.catch(() => {});
  return next;
};
const photoBookKey = id => (id === PHOTO_DEFAULT_BOOK_ID ? "photos" : PHOTO_BOOK_PREFIX + id);
function photoCurSettingsObj(){
  return {
    layout: ph.layout,
    fx: ph.fx,
    trans: ph.trans,
    every: ph.every,
    pulse: ph.pulse,
    kenBurns: ph.kenBurns,
    surface: ph.surface,
    frame: ph.frame,
    labels: ph.labels,
    motion: ph.motion,
    accent: ph.accent,
    title: ph.title,
    titlePos: ph.titlePos,
    notes: photoSanitizeNotes(ph.notes),
    stickers: photoSanitizeStickers(ph.stickers)
  };
}
function photoSyncSettingsToBook(bookRow){
  if(!bookRow || typeof bookRow !== "object") return;
  const kb = typeof bookRow.kenBurns === "boolean" ? bookRow.kenBurns : true;
  ph.layout = photoSanitizeLayout(bookRow.layout);
  ph.fx = photoSanitizeFx(bookRow.fx);
  ph.trans = photoSanitizeTrans(bookRow.trans);
  ph.every = photoSanitizeEvery(bookRow.every);
  ph.pulse = photoSanitizePulse(bookRow.pulse);
  ph.kenBurns = kb;
  ph.surface = photoSanitizeSurface(bookRow.surface);
  ph.frame = photoSanitizeFrame(bookRow.frame);
  ph.labels = photoSanitizeLabels(bookRow.labels);
  ph.motion = photoSanitizeMotion(bookRow.motion, kb);
  ph.accent = photoSanitizeAccent(bookRow.accent);
  ph.title = photoSanitizeTitle(bookRow.title);
  ph.titlePos = photoSanitizeTitlePos(bookRow.titlePos);
  if(Array.isArray(bookRow.notes)) ph.notes = photoSanitizeNotes(bookRow.notes);
  if(Array.isArray(bookRow.stickers)) ph.stickers = photoSanitizeStickers(bookRow.stickers);
  LS.set("ra_phlayout", ph.layout);
  LS.set("ra_phfx", ph.fx);
  LS.set("ra_phtrans", ph.trans);
  LS.set("ra_phevery", ph.every);
  LS.set("ra_phpulse", ph.pulse);
  LS.set("ra_phkb", ph.kenBurns);
  LS.set("ra_phsurface", ph.surface);
  LS.set("ra_phframe", ph.frame);
  LS.set("ra_phlabels", ph.labels);
  LS.set("ra_phmotion", ph.motion);
  LS.set("ra_phaccent", ph.accent);
  LS.set("ra_phtitle", ph.title);
  LS.set("ra_phtitlepos", ph.titlePos);
}
function photoMilkActive(){
  try{
    return !!(ph?.on && ph.surface === "milkdrop" && !cyber?.on && !mgb?.on);
  }catch{ return false; }
}
function photoVideosShouldPlay(){
  try{
    return !!(ph?.on && !ph.motionPaused && !calm
      && !(typeof document !== "undefined" && document.hidden)
      && !cyber?.on && !mgb?.on);
  }catch{ return false; }
}
function photoSyncVideos(){
  if(typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
  let paused = false, playStage = false;
  try{ paused = !!ph.motionPaused; playStage = photoVideosShouldPlay(); }catch{ return; }
  const studioOpen = !!$("#setup")?.classList?.contains?.("show");
  const playPreview = studioOpen && !paused && !(typeof calm === "boolean" && calm) && !document.hidden;
  for(const v of document.querySelectorAll("#phbg > video")){
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
    const active = playStage && ph.layout === "single" && v.classList?.contains?.("on") && !!v.getAttribute?.("src");
    if(active) v.play?.()?.catch?.(() => {});
    else v.pause?.();
  }
  for(const v of document.querySelectorAll("#phstage video")){
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
    if(playStage && !!v.getAttribute?.("src")) v.play?.()?.catch?.(() => {});
    else v.pause?.();
  }
  for(const v of document.querySelectorAll("#phs_prev video")){
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
    if(playPreview && !v.hidden && !!v.getAttribute?.("src")) v.play?.()?.catch?.(() => {});
    else v.pause?.();
  }
}
function photoReleaseVideosIn(root){
  if(!root || typeof root.querySelectorAll !== "function") return;
  for(const v of root.querySelectorAll("video")){
    try{ v.pause?.(); v.onloadeddata = null; v.onerror = null; v.removeAttribute?.("src"); v.load?.(); }catch{}
  }
}
function photoRevokeUrlList(urls){
  if(!Array.isArray(urls)) return;
  photoReleaseVideosIn($("#phstage"));
  photoReleaseVideosIn($("#phs_prev_stage"));
  for(const id of ["#phv0", "#phv1", "#phs_prev_vid"]){
    const v = $(id);
    if(v){ try{ v.pause?.(); v.onloadeddata = null; v.onerror = null; v.classList?.remove?.("on"); v.removeAttribute?.("src"); v.load?.(); }catch{} }
  }
  for(const u of urls){
    ph.posters?.delete?.(u);
    try{ URL.revokeObjectURL(u); }catch{}
  }
}
function photoCaptureVideoPoster(url, idx){
  if(!url || !ph.posters || ph.posters.has(url)) return Promise.resolve(ph.posters?.get?.(url)?.dataUrl || "");
  if(typeof document === "undefined" || typeof document.createElement !== "function") return Promise.resolve("");
  const v = document.createElement("video");
  if(!v || typeof v.addEventListener !== "function") return Promise.resolve("");
  if(!photoCaptureVideoPoster.inflight) photoCaptureVideoPoster.inflight = new Map();
  if(photoCaptureVideoPoster.inflight.has(url)) return photoCaptureVideoPoster.inflight.get(url);
  const prom = new Promise(resolve => {
    let done = false;
    const fin = dataUrl => {
      if(done) return;
      done = true;
      clearTimeout(tmr);
      v.onloadeddata = null; v.onseeked = null; v.onerror = null;
      try{ v.pause?.(); v.removeAttribute?.("src"); v.load?.(); }catch{}
      photoCaptureVideoPoster.inflight.delete(url);
      resolve(dataUrl || "");
    };
    const tmr = setTimeout(() => fin(""), 2400);
    const snap = () => {
      try{
        const vw = v.videoWidth || 320, vh = v.videoHeight || 180;
        const w = Math.min(320, Math.max(80, vw)), h = Math.max(45, Math.round((vh / Math.max(1, vw)) * w));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        const g = cv.getContext?.("2d");
        let dataUrl = "";
        if(g){
          g.drawImage(v, 0, 0, w, h);
          dataUrl = cv.toDataURL?.("image/jpeg", 0.78) || "";
        }
        const dur = Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration * 10) / 10 : 0;
        if(dataUrl){
          ph.posters.set(url, { dataUrl, dur });
          if(Number.isInteger(idx) && ph.meta[idx] && dur > 0 && !ph.meta[idx].dur){
            ph.meta[idx] = { ...ph.meta[idx], dur };
          }
          if(ph.urls[ph.i] === url && ph.surface === "blur") photoRenderOverlays();
          const thumbImg = $(`#phs_roll .phs_thumb:nth-child(${idx + 1}) img`);
          if(thumbImg && thumbImg.src !== dataUrl) thumbImg.src = dataUrl;
        }
        fin(dataUrl);
      }catch{ fin(""); }
    };
    v.muted = true; v.playsInline = true; v.preload = "metadata";
    v.onloadeddata = () => {
      if(Number.isFinite(v.duration) && v.duration > 0.25 && v.currentTime < 0.05){
        try{ v.currentTime = Math.min(0.12, v.duration * 0.25); return; }catch{}
      }
      snap();
    };
    v.onseeked = snap;
    v.onerror = () => fin("");
    try{ v.src = url; }catch{ fin(""); }
  });
  photoCaptureVideoPoster.inflight.set(url, prom);
  return prom;
}
function photoMakeMediaEl(url, meta, opts = {}){
  const isVid = photoIsVideoMeta(meta, url);
  const el = document.createElement(isVid ? "video" : "img");
  if(isVid){
    el.muted = true;
    el.defaultMuted = true;
    el.loop = true;
    el.playsInline = true;
    el.autoplay = !!opts.autoplay;
    el.preload = opts.preload || "metadata";
  } else {
    el.alt = "";
  }
  el.src = url;
  el.draggable = false;
  if(meta?.focus && meta.focus !== "center") el.style.objectPosition = photoFocusPosCss(meta.focus);
  return el;
}
function photoEnsureStageEls(){
  const bg = $("#phbg");
  if(!bg || typeof document === "undefined") return { bg:null, stage:null, fx:null, amb:null, notes:null, title:null, singleCap:null };
  let amb = $("#ph_amb");
  if(!amb){
    amb = document.createElement("img");
    amb.id = "ph_amb";
    amb.alt = "";
    amb.setAttribute?.("aria-hidden", "true");
    bg.prepend?.(amb);
  }
  let v0 = $("#phv0"), v1 = $("#phv1");
  if(!v0){
    v0 = document.createElement("video");
    v0.id = "phv0"; v0.muted = true; v0.defaultMuted = true; v0.loop = true; v0.playsInline = true; v0.preload = "metadata";
    bg.append?.(v0);
  }
  if(!v1){
    v1 = document.createElement("video");
    v1.id = "phv1"; v1.muted = true; v1.defaultMuted = true; v1.loop = true; v1.playsInline = true; v1.preload = "metadata";
    bg.append?.(v1);
  }
  let st = $("#phstage");
  if(!st){
    st = document.createElement("div");
    st.id = "phstage";
    st.setAttribute?.("aria-hidden", "true");
    bg.append?.(st);
  }
  let notes = $("#ph_notes_layer");
  if(!notes){
    notes = document.createElement("div");
    notes.id = "ph_notes_layer";
    notes.setAttribute?.("aria-hidden", "true");
    bg.append?.(notes);
  }
  let title = $("#ph_board_title");
  if(!title){
    title = document.createElement("div");
    title.id = "ph_board_title";
    title.setAttribute?.("aria-hidden", "true");
    bg.append?.(title);
  }
  let singleCap = $("#ph_single_cap");
  if(!singleCap){
    singleCap = document.createElement("div");
    singleCap.id = "ph_single_cap";
    singleCap.setAttribute?.("aria-hidden", "true");
    bg.append?.(singleCap);
  }
  let fxOv = $("#phfx_ov");
  if(!fxOv){
    fxOv = document.createElement("div");
    fxOv.id = "phfx_ov";
    fxOv.setAttribute?.("aria-hidden", "true");
    bg.append?.(fxOv);
  }
  return { bg, stage:st, fx:fxOv, amb, notes, title, singleCap };
}
function photoSyncDomAttrs(){
  const { bg, stage: stageEl } = photoEnsureStageEls();
  const milkOn = photoMilkActive();
  if(typeof document !== "undefined" && document.body?.classList){
    document.body.classList.toggle("ph-milk", milkOn);
  }
  if(milkOn){
    if($("#mdc") && $("#mdo") && $("#wall") && $("#mdc").parentElement !== $("#wall")
      && (wall || fill || stage || document.body?.classList?.contains?.("idle") || document.body?.classList?.contains?.("sngstage") || document.body?.classList?.contains?.("pgstage") || document.body?.classList?.contains?.("vpstage"))){
      $("#wall").prepend($("#mdc"), $("#mdo"));
    }
    if((!viz && !viz2d) || vizGl?.isContextLost?.()) initViz?.().catch?.(() => {});
    sizeViz?.();
  }
  if(!bg){ photoSyncVideos(); return; }
  const isFast = ph.every === "beat" || (typeof ph.every === "number" && ph.every > 0 && ph.every <= 5);
  if(bg.dataset){
    bg.dataset.layout = ph.layout;
    bg.dataset.fx = ph.fx;
    bg.dataset.trans = ph.trans;
    bg.dataset.kb = ph.kenBurns ? "1" : "0";
    bg.dataset.fast = isFast ? "1" : "0";
    bg.dataset.pulse = ph.pulse;
    bg.dataset.dir = ph.lastDir < 0 ? "prev" : "next";
    bg.dataset.surface = ph.surface;
    bg.dataset.frame = ph.frame;
    bg.dataset.labels = ph.labels;
    bg.dataset.motion = ph.motion;
    bg.dataset.accent = ph.accent;
    bg.dataset.arrange = ph.arrange ? "1" : "0";
  }
  if(stageEl?.dataset){
    stageEl.dataset.layout = ph.layout;
    stageEl.dataset.surface = ph.surface;
    stageEl.dataset.frame = ph.frame;
    stageEl.dataset.labels = ph.labels;
    stageEl.dataset.motion = ph.motion;
    stageEl.dataset.accent = ph.accent;
  }
  bg.style?.setProperty?.("--ph-bright", ph.bright.toFixed(2));
  if(!ph.on){
    ph.pulseVal = 0;
    ph.lastPulseCss = "";
    bg.style?.setProperty?.("--ph-pulse", "0");
    bg.style?.setProperty?.("--ph-scale", "1");
    bg.style?.setProperty?.("--ph-glow", "0");
  }
  photoRenderOverlays();
  photoSyncVideos();
}
function photoClearStageEl(stageEl){
  if(!stageEl) return;
  photoReleaseVideosIn(stageEl);
  stageEl.textContent = "";
  stageEl.innerHTML = "";
  if(stageEl.classList){
    stageEl.classList.remove("ph_enter_a", "ph_enter_b");
  }
}
function photoBuildMetaList(files, rawMeta){
  const mArr = Array.isArray(rawMeta) ? rawMeta : [];
  return files.map((b, idx) => {
    const row = mArr[idx] && typeof mArr[idx] === "object" ? mArr[idx] : {};
    const nm = photoSanitizeCaption(row.name || (typeof b.name === "string" ? b.name.replace(/\.[^.]+$/, "") : "")) || ("Photo " + (idx + 1));
    const cap = photoSanitizeCaption(row.caption || "");
    const date = photoSanitizeDate(row.date || "");
    const focus = photoSanitizeFocus(row.focus);
    const pinned = !!row.pinned;
    const mime = photoNormalizeMime(b.type || row.mime || "");
    const kind = photoMediaKind(mime, b.name || row.name);
    const dur = Number.isFinite(row.dur) && row.dur > 0 ? Math.round(row.dur * 10) / 10 : 0;
    const x = Number.isFinite(row.x) ? Math.round(clampNum(row.x, 8, 92, 50) * 10) / 10 : null;
    const y = Number.isFinite(row.y) ? Math.round(clampNum(row.y, 10, 90, 50) * 10) / 10 : null;
    const rot = Number.isFinite(row.rot) ? Math.round(clampNum(row.rot, -30, 30, 0) * 10) / 10 : null;
    const scale = Number.isFinite(row.scale) ? Math.round(clampNum(row.scale, 0.6, 1.6, 1) * 100) / 100 : null;
    const z = Number.isFinite(row.z) ? Math.max(1, Math.min(40, Math.trunc(row.z))) : null;
    return { name:nm, caption:cap, date, focus, pinned, mime, kind, dur, x, y, rot, scale, z };
  });
}
function photoCardLabelText(meta, idx, total, lay){
  if(ph.labels === "off") return "";
  const cap = meta?.caption ? String(meta.caption) : "";
  if(cap) return cap;
  if(ph.labels === "captions") return "";
  if(lay === "filmstrip") return String(idx + 1).padStart(2, "0") + "A";
  if(lay === "grid") return ph.labels === "all" ? (String(idx + 1).padStart(2, "0") + "/" + String(total).padStart(2, "0")) : "";
  const nm = meta?.name ? String(meta.name) : "";
  if(ph.labels === "smart") return (nm && !photoLooksLikeFilename(nm)) ? nm : "";
  return nm || ("Frame " + (idx + 1));
}
function photoFocusPosCss(focusId){
  const found = PHOTO_FOCUSES.find(f => f[0] === focusId);
  return found ? found[2] : "50% 50%";
}
function photoStageContextOk(){
  if(typeof document === "undefined" || !document.body) return true;
  const cl = document.body.classList;
  return !(cl?.contains?.("stage") || cl?.contains?.("vpstage") || cl?.contains?.("sngstage") || cl?.contains?.("pgstage"));
}
function photoStartInlineCaption(fig, idx){
  if(!fig || typeof document === "undefined") return;
  const old = fig.querySelector?.(".ph_inline_cap");
  if(old){ old.focus?.(); return; }
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "ph_inline_cap";
  inp.maxLength = PHOTO_LIMITS.maxCaptionLen;
  inp.placeholder = "Caption for this photo...";
  inp.value = ph.meta[idx]?.caption || "";
  const stopEv = e => e?.stopPropagation?.();
  inp.onpointerdown = stopEv;
  inp.onclick = stopEv;
  inp.ondblclick = stopEv;
  let closed = false;
  const finish = save => {
    if(closed) return;
    closed = true;
    const val = inp.value;
    inp.remove?.();
    if(save) photoSetCaption(idx, val);
  };
  inp.onkeydown = e => {
    e?.stopPropagation?.();
    if(e.key === "Enter"){ e.preventDefault?.(); finish(true); }
    else if(e.key === "Escape"){ e.preventDefault?.(); finish(false); }
  };
  inp.onblur = () => finish(inp.value.trim() !== (ph.meta[idx]?.caption || "").trim());
  fig.append(inp);
  inp.focus?.();
  inp.select?.();
}
function photoSchedulePersist(){
  clearTimeout(photoPersistTimer);
  photoPersistTimer = setTimeout(() => {
    photoPersistActiveMetaAndSettings().catch(() => {});
  }, 180);
}
function photoBindOverlayDrag(el, hostEl, initX, initY, bounds, onDragDone, onTap){
  let downX = 0, downY = 0;
  el.addEventListener?.("pointerdown", ev => {
    if(ev.button && ev.button !== 0) return;
    ev.preventDefault?.();
    ev.stopPropagation?.();
    const hostRect = hostEl.getBoundingClientRect?.();
    if(!hostRect || !hostRect.width || !hostRect.height) return;
    try{ el.setPointerCapture?.(ev.pointerId); }catch{}
    downX = ev.clientX; downY = ev.clientY;
    let curX = initX, curY = initY, dragged = false;
    el.classList?.add?.("ph_dragging");
    const onMove = mv => {
      if(Math.hypot(mv.clientX - downX, mv.clientY - downY) >= 4) dragged = true;
      curX = Math.round(clampNum(initX + ((mv.clientX - downX) / hostRect.width) * 100, bounds[0], bounds[1], initX) * 10) / 10;
      curY = Math.round(clampNum(initY + ((mv.clientY - downY) / hostRect.height) * 100, bounds[2], bounds[3], initY) * 10) / 10;
      el.style.left = curX + "%";
      el.style.top = curY + "%";
    };
    const onUp = () => {
      removeEventListener?.("pointermove", onMove, true);
      removeEventListener?.("pointerup", onUp, true);
      removeEventListener?.("pointercancel", onUp, true);
      el.classList?.remove?.("ph_dragging");
      onDragDone(dragged, curX, curY, downX, downY);
      if(!dragged) onTap?.(downX, downY);
    };
    addEventListener?.("pointermove", onMove, true);
    addEventListener?.("pointerup", onUp, true);
    addEventListener?.("pointercancel", onUp, true);
  });
}
function photoChooseSlots(n, start, metaArr, count){
  const pinnedList = [];
  for(let idx = 0; idx < n; idx++){
    if(metaArr[idx]?.pinned) pinnedList.push(idx);
  }
  const chosen = [];
  const used = new Set();
  if(count > 1 && pinnedList.length){
    chosen.push(start);
    used.add(start);
    for(const pid of pinnedList){
      if(chosen.length >= count) break;
      if(!used.has(pid)){ chosen.push(pid); used.add(pid); }
    }
  }
  for(let k = 0; chosen.length < count && k < n; k++){
    const idx = (start + k) % n;
    if(!used.has(idx)){ chosen.push(idx); used.add(idx); }
  }
  return chosen;
}
function photoRenderOverlays(){
  const { amb, notes, title, singleCap } = photoEnsureStageEls();
  const pairs = [
    { amb, notes, title, mini:false, lay:ph.layout }
  ];
  const prevBox = $("#phs_prev");
  if(prevBox){
    if(prevBox.dataset){
      prevBox.dataset.layout = ph.layout;
      prevBox.dataset.fx = ph.fx;
      prevBox.dataset.surface = ph.surface;
      prevBox.dataset.frame = ph.frame;
      prevBox.dataset.labels = ph.labels;
      prevBox.dataset.motion = ph.motion;
      prevBox.dataset.accent = ph.accent;
    }
    const prevSt = $("#phs_prev_stage");
    if(prevSt?.dataset){
      prevSt.dataset.layout = ph.layout;
      prevSt.dataset.surface = ph.surface;
      prevSt.dataset.frame = ph.frame;
      prevSt.dataset.labels = ph.labels;
      prevSt.dataset.motion = ph.motion;
      prevSt.dataset.accent = ph.accent;
    }
    pairs.push({
      amb: $("#phs_prev_amb"),
      notes: $("#phs_prev_notes"),
      title: $("#phs_prev_title"),
      mini: true,
      lay: ph.layout
    });
  }
  const activeUrl = ph.urls.length ? ph.urls[Math.max(0, ph.i)] : "";
  for(const p of pairs){
    const ambUrl = activeUrl || (p.mini ? (photoGetSampleFrames()[0]?.url || "") : "");
    if(p.amb){
      const heroMeta = ph.urls.length ? ph.meta[Math.max(0, ph.i)] : null;
      const ambIsVid = !!(activeUrl && photoIsVideoMeta(heroMeta, activeUrl));
      const vidPoster = ambIsVid ? (ph.posters?.get?.(activeUrl)?.dataUrl || "") : "";
      if(ambIsVid && !vidPoster && ph.surface === "blur" && p.lay !== "single") photoCaptureVideoPoster(activeUrl, Math.max(0, ph.i));
      const finalAmbUrl = ambIsVid ? vidPoster : ambUrl;
      if(ph.surface === "blur" && p.lay !== "single" && finalAmbUrl){
        if(p.amb.src !== finalAmbUrl) p.amb.src = finalAmbUrl;
        p.amb.hidden = false;
      } else {
        p.amb.removeAttribute?.("src");
        p.amb.hidden = true;
      }
    }
    if(p.title){
      const showTtl = !!(ph.title && ph.titlePos !== "off" && ph.urls.length);
      if(p.title.dataset) p.title.dataset.pos = ph.titlePos;
      p.title.textContent = showTtl ? ph.title : "";
      p.title.hidden = !showTtl;
    }
    if(p.notes){
      p.notes.textContent = "";
      p.notes.innerHTML = "";
      const showNotes = (p.lay === "polaroid" || p.lay === "pinboard") && ph.notes.length > 0;
      const showStickers = Array.isArray(ph.stickers) && ph.stickers.length > 0;
      p.notes.hidden = !(showNotes || showStickers);
      const bindIdleMenu = (el, openFn) => {
        let sx = 0, sy = 0, moved = false;
        el.addEventListener?.("pointerdown", ev => { sx = ev.clientX; sy = ev.clientY; moved = false; });
        el.addEventListener?.("pointermove", ev => { if(Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) moved = true; });
        el.onclick = ev => {
          if(moved || !photoStageContextOk() || performance.now() - photoLastSwipeAt < 250) return;
          ev?.stopPropagation?.();
          openFn(ev);
        };
        el.oncontextmenu = ev => {
          if(!photoStageContextOk()) return;
          ev?.preventDefault?.(); ev?.stopPropagation?.();
          openFn(ev);
        };
      };
      if(showNotes){
        for(const nt of ph.notes){
          const el = document.createElement("div");
          el.className = "ph_note ph_note_" + nt.color + ((p.mini || ph.arrange) ? " ph_draggable" : "") + (ph.selectedNoteId === nt.id ? " ph_sel" : "");
          if(el.dataset) el.dataset.note = nt.id;
          el.style.left = nt.x + "%";
          el.style.top = nt.y + "%";
          el.style.setProperty?.("--ph-note-rot", nt.rot + "deg");
          el.textContent = nt.text;
          if(p.mini || ph.arrange){
            photoBindOverlayDrag(
              el, p.notes, nt.x, nt.y, [8, 92, 10, 90],
              (dragged, curX, curY) => {
                const hadCardSel = ph.selectedIdx >= 0;
                ph.selectedNoteId = nt.id;
                ph.selectedStickerId = "";
                ph.selectedIdx = -1;
                if(hadCardSel && ph.arrange && !p.mini) photoRenderStageInto($("#phstage"), ph.layout, false);
                if(dragged) photoNoteUpdate(nt.id, { x:curX, y:curY });
              },
              (dx, dy) => {
                if(ph.arrange && !p.mini) photoOpenNoteMenu({ clientX:dx, clientY:dy, stopPropagation(){} }, nt.id);
              }
            );
            el.oncontextmenu = ev => {
              if(!photoStageContextOk()) return;
              ev?.preventDefault?.(); ev?.stopPropagation?.();
              photoOpenNoteMenu(ev, nt.id);
            };
          } else {
            bindIdleMenu(el, ev => photoOpenNoteMenu(ev, nt.id));
          }
          p.notes.append(el);
        }
      }
      if(showStickers){
        for(const st of ph.stickers){
          const meta = PHOTO_STICKERS[st.kind] || PHOTO_STICKERS.pin;
          const el = document.createElement("div");
          el.className = "ph_sticker" + ((p.mini || ph.arrange) ? " ph_draggable" : "") + (ph.selectedStickerId === st.id ? " ph_sel" : "");
          if(el.dataset) el.dataset.sticker = st.id;
          el.title = meta.label + ((p.mini || ph.arrange) ? " (drag · tap to edit)" : "");
          el.style.left = st.x + "%";
          el.style.top = st.y + "%";
          el.style.setProperty?.("--ph-stk-rot", st.rot + "deg");
          el.style.setProperty?.("--ph-stk-scale", String(st.scale));
          const cv = document.createElement("canvas");
          cv.className = "ph_stk_cv";
          cv.width = 64; cv.height = 64;
          const sctx = cv.getContext?.("2d");
          if(sctx) photoDrawSticker(sctx, st.kind, 32, 32, 26, 0);
          el.append(cv);
          if(p.mini || ph.arrange){
            photoBindOverlayDrag(
              el, p.notes, st.x, st.y, [6, 94, 8, 92],
              (dragged, curX, curY) => {
                const hadCardSel = ph.selectedIdx >= 0;
                ph.selectedStickerId = st.id;
                ph.selectedNoteId = "";
                ph.selectedIdx = -1;
                if(hadCardSel && ph.arrange && !p.mini) photoRenderStageInto($("#phstage"), ph.layout, false);
                if(dragged) photoStickerUpdate(st.id, { x:curX, y:curY });
              },
              (dx, dy) => {
                if(ph.arrange && !p.mini) photoOpenStickerMenu({ clientX:dx, clientY:dy, stopPropagation(){} }, st.id);
                else if(p.mini) photoStickerUpdate(st.id, { rot: Math.round(((st.rot + 15 + 28) % 56) - 28) });
              }
            );
            el.oncontextmenu = ev => {
              if(!photoStageContextOk()) return;
              ev?.preventDefault?.(); ev?.stopPropagation?.();
              photoOpenStickerMenu(ev, st.id);
            };
          } else {
            bindIdleMenu(el, ev => photoOpenStickerMenu(ev, st.id));
          }
          p.notes.append(el);
        }
      }
    }
  }
  if(singleCap){
    const curMeta = ph.urls.length ? ph.meta[Math.max(0, ph.i)] : null;
    const capTxt = curMeta ? photoCardLabelText(curMeta, Math.max(0, ph.i), ph.urls.length, "single") : "";
    const dateTxt = (curMeta && ph.labels !== "off" && curMeta.date) ? curMeta.date : "";
    const txt = (capTxt && dateTxt) ? `${capTxt} · ${dateTxt}` : (capTxt || dateTxt);
    const showSingle = !!(ph.layout === "single" && ph.urls.length && txt);
    singleCap.textContent = showSingle ? txt : "";
    singleCap.hidden = !showSingle;
  }
}
function photoOpenInlinePrompt(opts){
  if(typeof document === "undefined" || !document.body){
    return;
  }
  let pop = $("#ph_inline_pop");
  if(pop) pop.remove?.();
  pop = document.createElement("div");
  pop.id = "ph_inline_pop";
  pop.onclick = e => e?.stopPropagation?.();
  pop.onpointerdown = e => e?.stopPropagation?.();
  const ttl = document.createElement("div");
  ttl.className = "ph_ip_ttl";
  ttl.textContent = opts?.title || "Edit Text";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.value = String(opts?.value ?? "");
  inp.placeholder = String(opts?.placeholder ?? "");
  if(opts?.maxLen) inp.maxLength = opts.maxLen;
  inp.autocomplete = "off";
  let curColor = opts?.color || (opts?.colors?.[0] || "butter");
  pop.append(ttl, inp);
  if(Array.isArray(opts?.colors) && opts.colors.length){
    const cRow = document.createElement("div");
    cRow.className = "ph_ip_cols";
    for(const c of opts.colors){
      const cb = document.createElement("button");
      cb.type = "button";
      cb.textContent = c[0].toUpperCase() + c.slice(1);
      cb.className = c === curColor ? "on" : "";
      cb.onclick = () => {
        curColor = c;
        for(const sib of cRow.children) sib.classList?.toggle?.("on", sib === cb);
      };
      cRow.append(cb);
    }
    pop.append(cRow);
  }
  const acts = document.createElement("div");
  acts.className = "ph_ip_acts";
  const close = () => { pop.remove?.(); };
  const commit = () => {
    const val = inp.value;
    close();
    opts?.onSave?.(val, curColor);
  };
  const cancelB = document.createElement("button");
  cancelB.type = "button"; cancelB.textContent = "Cancel"; cancelB.onclick = close;
  const saveB = document.createElement("button");
  saveB.type = "button"; saveB.textContent = "Save"; saveB.className = "on"; saveB.onclick = commit;
  acts.append(cancelB, saveB);
  pop.append(acts);
  inp.onkeydown = e => {
    if(e.key === "Enter"){ e.preventDefault?.(); commit(); }
    else if(e.key === "Escape"){ e.preventDefault?.(); close(); }
  };
  const host = document.fullscreenElement || document.body;
  host.append?.(pop);
  inp.focus?.();
  inp.select?.();
}
function photoOpenNoteMenu(ev, noteId){
  if(typeof showMenu !== "function") return;
  const nt = ph.notes.find(n => n.id === noteId);
  if(!nt) return;
  const editNote = () => {
    photoOpenInlinePrompt({
      title:"Edit Sticky Note",
      value:nt.text,
      placeholder:"Write a short note…",
      maxLen:120,
      colors:PHOTO_NOTE_COLORS,
      color:nt.color,
      onSave:(val, col) => { if(val && val.trim()) photoNoteUpdate(noteId, { text:val, color:col }); }
    });
  };
  showMenu(ev, [
    { hd:"STICKY NOTE" },
    { label:"Edit Note…", fn:editNote },
    { sub:"Note Color", items:() => PHOTO_NOTE_COLORS.map(c => ({
      label:c[0].toUpperCase() + c.slice(1),
      on:() => (ph.notes.find(x => x.id === noteId)?.color === c),
      stay:true,
      fn:() => photoNoteUpdate(noteId, { color:c })
    })) },
    { label:ph.arrange ? "Done Arranging" : "Move & Arrange Photos…", fn:() => photoArrangeSet(!ph.arrange) },
    { hr:1 },
    { label:"Delete Note", fn:() => photoNoteRemove(noteId) }
  ], null, { ignoreShutBy:true });
}
function photoOpenCardMenu(ev, idx){
  if(typeof showMenu !== "function") return;
  const pos = Math.max(0, Math.min(ph.urls.length - 1, Math.trunc(Number(idx) || 0)));
  const m = ph.meta[pos];
  if(!m) return;
  const hdr = (m.caption || (!photoLooksLikeFilename(m.name) ? m.name : "") || ("Photo " + (pos + 1))).toUpperCase().slice(0, 32);
  showMenu(ev, [
    { hd:hdr },
    { label:"Spotlight This Photo", on:() => ph.i === pos, fn:() => photoShow(0, { exactIndex:pos }) },
    { label:ph.arrange ? "Done Arranging" : "Move & Arrange Photos…", fn:() => photoArrangeSet(!ph.arrange) },
    { label:"Edit Caption…", fn:() => {
      const fig = [...document.querySelectorAll?.("#phstage .ph_card") || []].find(el => Number(el.dataset?.idx) === pos);
      if(fig){ photoStartInlineCaption(fig, pos); return; }
      photoOpenInlinePrompt({
        title:"Caption for Photo " + (pos + 1),
        value:m.caption || "",
        placeholder:"Photo caption…",
        maxLen:80,
        onSave:val => photoSetCaption(pos, val)
      });
    } },
    { label:() => ph.meta[pos]?.pinned ? "Pinned on Board" : "Pin on Board", on:() => !!ph.meta[pos]?.pinned, stay:true, fn:() => photoTogglePin(pos) },
    { sub:"Crop Focus (Faces)", items:() => PHOTO_FOCUSES.map(([fid, flbl]) => ({
      label:flbl, on:() => (ph.meta[pos]?.focus || "center") === fid, stay:true, fn:() => photoSetFocus(pos, fid)
    })) },
    { sub:"Tilt & Size", items:() => [
      { label:"Tilt Left (-5°)", stay:true, fn:() => photoSetPlacement(pos, { rot:(ph.meta[pos]?.rot ?? 0) - 5 }) },
      { label:"Tilt Right (+5°)", stay:true, fn:() => photoSetPlacement(pos, { rot:(ph.meta[pos]?.rot ?? 0) + 5 }) },
      { label:"Straighten (0°)", stay:true, fn:() => photoSetPlacement(pos, { rot:0 }) },
      { hr:1 },
      { label:"Larger (+10%)", stay:true, fn:() => photoSetPlacement(pos, { scale:(ph.meta[pos]?.scale ?? 1) + 0.1 }) },
      { label:"Smaller (-10%)", stay:true, fn:() => photoSetPlacement(pos, { scale:(ph.meta[pos]?.scale ?? 1) - 0.1 }) },
      { label:"Reset Photo Position", fn:() => photoSetPlacement(pos, { x:null, y:null, rot:null, scale:null, z:null }) }
    ] },
    { hr:1 },
    { sub:"Quick Vibes", items:() => Object.values(PHOTO_VIBES).map(v => ({ label:v.label, fn:() => photoApplyVibe(v.id) })) },
    { sub:"Backdrop Surface", items:() => Object.values(PHOTO_SURFACES).map(s => ({ label:s.label, on:() => ph.surface === s.id, stay:true, fn:() => photoSetSurface(s.id) })) },
    ...(ph.surface === "milkdrop" ? [{ sub:"Live MilkDrop Preset", items:() => [
      { hd:photoMilkPresetLabel().toUpperCase().slice(0, 32) },
      { label:"Previous Preset", stay:true, fn:() => { stepPreset(-1); ph.studioRefresh?.({ placementOnly:true }); } },
      { label:"Next Preset", stay:true, fn:() => { stepPreset(1); ph.studioRefresh?.({ placementOnly:true }); } },
      { label:"Random Preset", stay:true, fn:() => { setPreset(rndPick()); ph.studioRefresh?.({ placementOnly:true }); } }
    ] }] : []),
    { sub:"Frame Style", items:() => Object.values(PHOTO_FRAMES).map(f => ({ label:f.label, on:() => ph.frame === f.id, stay:true, fn:() => photoSetFrame(f.id) })) },
    { sub:"Labels", items:() => Object.values(PHOTO_LABELS).map(l => ({ label:l.label, on:() => ph.labels === l.id, stay:true, fn:() => photoSetLabels(l.id) })) },
    { label:"Photos & Scrapbook Studio…", fn:photoStudioOpen }
  ], null, { ignoreShutBy:true });
}
function photoRenderStageInto(stageEl, layoutId, mini = false, overrideData = null){
  if(!stageEl || typeof document === "undefined") return;
  photoClearStageEl(stageEl);
  const srcUrls = Array.isArray(overrideData?.urls) ? overrideData.urls : ph.urls;
  const srcMeta = Array.isArray(overrideData?.meta) ? overrideData.meta : ph.meta;
  const n = srcUrls.length;
  const lay = photoSanitizeLayout(layoutId);
  if(stageEl.dataset){
    stageEl.dataset.layout = lay;
    stageEl.dataset.surface = ph.surface;
    stageEl.dataset.frame = ph.frame;
    stageEl.dataset.labels = ph.labels;
    stageEl.dataset.motion = ph.motion;
    stageEl.dataset.accent = ph.accent;
  }
  if(!n || lay === "single") return;
  const spec = PHOTO_LAYOUTS[lay] || PHOTO_LAYOUTS.polaroid;
  const count = Math.min(spec.slots, n);
  if(stageEl.dataset) stageEl.dataset.count = String(count);
  const start = overrideData ? 0 : (ph.i >= 0 ? ph.i : 0);
  const chosen = photoChooseSlots(n, start, srcMeta, count);
  const renderOrder = chosen.map((idx, slot) => ({ slot, idx }));
  const canDrag = !overrideData && (lay === "polaroid" || lay === "pinboard") && (mini || ph.arrange);
  const makeCard = ({ slot, idx }) => {
    const meta = srcMeta[idx] || { name:"Photo " + (idx + 1), caption:"", date:"", focus:"center", pinned:false, x:null, y:null, rot:null, scale:null, z:null };
    const fig = document.createElement("figure");
    fig.className = "ph_card ph_" + lay + (slot === 0 ? " ph_hero" : "") + (meta.pinned ? " ph_pinned" : "") + (canDrag ? " ph_draggable" : "") + ((mini || ph.arrange) && ph.selectedIdx === idx ? " ph_sel" : "");
    if(fig.dataset){
      fig.dataset.slot = String(slot);
      fig.dataset.idx = String(idx);
    }
    if(lay === "polaroid" || lay === "pinboard"){
      const hasXY = meta.x != null && meta.y != null;
      if(hasXY){
        fig.classList?.add?.("ph_placed");
        fig.style.left = meta.x + "%";
        fig.style.top = meta.y + "%";
        fig.style.right = "auto";
        fig.style.bottom = "auto";
      }
      if(hasXY || meta.rot != null || meta.scale != null || meta.z != null){
        fig.style.setProperty?.("--ph-rot", (meta.rot ?? 0) + "deg");
        fig.style.setProperty?.("--ph-card-scale", String(meta.scale ?? 1));
        if(meta.z != null) fig.style.zIndex = String(meta.z);
      }
    }
    const mediaEl = photoMakeMediaEl(srcUrls[idx], meta, { autoplay: !mini && photoVideosShouldPlay() });
    if(photoIsVideoMeta(meta, srcUrls[idx]) && !overrideData) photoCaptureVideoPoster(srcUrls[idx], idx);
    fig.append(mediaEl);
    const labelTxt = photoCardLabelText(meta, idx, n, lay);
    const dateTxt = (ph.labels !== "off" && meta.date) ? meta.date : "";
    if(labelTxt || dateTxt){
      const cap = document.createElement("figcaption");
      cap.className = "ph_cap";
      if(dateTxt){
        if(labelTxt) cap.append(document.createTextNode(labelTxt));
        const dtEl = document.createElement("small");
        dtEl.className = "ph_date";
        dtEl.textContent = dateTxt;
        cap.append(dtEl);
      } else {
        cap.textContent = labelTxt;
      }
      fig.append(cap);
    }
    if(canDrag){
      fig.addEventListener?.("pointerdown", ev => {
        if(ev.button && ev.button !== 0) return;
        if(ev.target?.closest?.(".ph_card_tools,.ph_inline_cap,input,button")) return;
        ev.preventDefault?.();
        ev.stopPropagation?.();
        const stageRect = stageEl.getBoundingClientRect?.();
        const figRect = fig.getBoundingClientRect?.();
        if(!stageRect || !stageRect.width || !stageRect.height) return;
        try{ fig.setPointerCapture?.(ev.pointerId); }catch{}
        const startX = meta.x != null ? meta.x : Math.round(clampNum(figRect ? (((figRect.left + figRect.width / 2 - stageRect.left) / stageRect.width) * 100) : 50, 8, 92, 50) * 10) / 10;
        const startY = meta.y != null ? meta.y : Math.round(clampNum(figRect ? (((figRect.top + figRect.height / 2 - stageRect.top) / stageRect.height) * 100) : 50, 10, 90, 50) * 10) / 10;
        const downClientX = ev.clientX, downClientY = ev.clientY;
        const nextZ = ++ph.topZ;
        let curX = startX, curY = startY, dragged = false;
        fig.classList?.add?.("ph_placed", "ph_dragging");
        fig.style.left = startX + "%";
        fig.style.top = startY + "%";
        fig.style.right = "auto";
        fig.style.bottom = "auto";
        fig.style.zIndex = String(nextZ);
        const onMove = mv => {
          if(Math.hypot(mv.clientX - downClientX, mv.clientY - downClientY) >= 4) dragged = true;
          curX = Math.round(clampNum(startX + ((mv.clientX - downClientX) / stageRect.width) * 100, 8, 92, startX) * 10) / 10;
          curY = Math.round(clampNum(startY + ((mv.clientY - downClientY) / stageRect.height) * 100, 10, 90, startY) * 10) / 10;
          fig.style.left = curX + "%";
          fig.style.top = curY + "%";
        };
        const onUp = () => {
          removeEventListener?.("pointermove", onMove, true);
          removeEventListener?.("pointerup", onUp, true);
          removeEventListener?.("pointercancel", onUp, true);
          fig.classList?.remove?.("ph_dragging");
          const hadNoteSel = !!ph.selectedNoteId;
          ph.selectedIdx = idx;
          ph.selectedNoteId = "";
          if(hadNoteSel) photoRenderOverlays();
          if(dragged){
            photoSetPlacement(idx, { x:curX, y:curY, rot:meta.rot ?? 0, scale:meta.scale ?? 1, z:Math.min(40, nextZ) });
          } else if(mini){
            photoShow(0, { exactIndex:idx });
          } else {
            photoRenderStageInto($("#phstage"), ph.layout, false);
          }
        };
        addEventListener?.("pointermove", onMove, true);
        addEventListener?.("pointerup", onUp, true);
        addEventListener?.("pointercancel", onUp, true);
      });
      if(ph.arrange && !mini){
        fig.ondblclick = ev => { ev?.stopPropagation?.(); photoStartInlineCaption(fig, idx); };
        fig.onwheel = ev => {
          if(ph.selectedIdx !== idx) return;
          ev?.preventDefault?.(); ev?.stopPropagation?.();
          if(ev.shiftKey) photoSetPlacement(idx, { rot:(ph.meta[idx]?.rot ?? 0) + (ev.deltaY > 0 ? 4 : -4) });
          else photoSetPlacement(idx, { scale:(ph.meta[idx]?.scale ?? 1) + (ev.deltaY > 0 ? -0.06 : 0.06) });
        };
        if(ph.selectedIdx === idx){
          const tools = document.createElement("div");
          tools.className = "ph_card_tools";
          tools.onpointerdown = e => e?.stopPropagation?.();
          const addT = (lbl, ttl, fn) => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = lbl;
            b.title = ttl;
            b.onclick = e => { e?.stopPropagation?.(); fn(); };
            tools.append(b);
          };
          addT("↺", "Tilt left", () => photoSetPlacement(idx, { rot:(ph.meta[idx]?.rot ?? 0) - 5 }));
          addT("↻", "Tilt right", () => photoSetPlacement(idx, { rot:(ph.meta[idx]?.rot ?? 0) + 5 }));
          addT("−", "Smaller", () => photoSetPlacement(idx, { scale:(ph.meta[idx]?.scale ?? 1) - 0.1 }));
          addT("+", "Larger", () => photoSetPlacement(idx, { scale:(ph.meta[idx]?.scale ?? 1) + 0.1 }));
          addT("📌", ph.meta[idx]?.pinned ? "Unpin" : "Pin on board", () => photoTogglePin(idx));
          addT("◎", "Cycle crop focus", () => {
            const curF = photoSanitizeFocus(ph.meta[idx]?.focus);
            const fi = PHOTO_FOCUSES.findIndex(f => f[0] === curF);
            photoSetFocus(idx, PHOTO_FOCUSES[(fi + 1) % PHOTO_FOCUSES.length][0]);
          });
          addT("✎", "Edit caption", () => photoStartInlineCaption(fig, idx));
          fig.append(tools);
        }
      }
    } else if(!mini){
      let px = 0, py = 0, pmoved = false;
      fig.addEventListener?.("pointerdown", ev => { px = ev.clientX; py = ev.clientY; pmoved = false; });
      fig.addEventListener?.("pointermove", ev => { if(Math.hypot(ev.clientX - px, ev.clientY - py) > 8) pmoved = true; });
      fig.onclick = ev => {
        if(pmoved || !photoStageContextOk() || performance.now() - photoLastSwipeAt < 250) return;
        ev?.stopPropagation?.();
        photoOpenCardMenu(ev, idx);
      };
      fig.oncontextmenu = ev => {
        if(!photoStageContextOk()) return;
        ev?.preventDefault?.(); ev?.stopPropagation?.();
        photoOpenCardMenu(ev, idx);
      };
    }
    return fig;
  };
  if(lay === "filmstrip"){
    const track = document.createElement("div");
    track.className = "ph_film_track";
    for(const item of renderOrder) track.append(makeCard(item));
    stageEl.append(track);
  } else {
    for(const item of renderOrder) stageEl.append(makeCard(item));
  }
  if(!mini && stageEl.classList){
    const cls = (ph.seq & 1) ? "ph_enter_a" : "ph_enter_b";
    stageEl.classList.add(cls);
  }
  photoSyncVideos();
}
async function photoBooksList(){
  const raw = await kvDb("get", PHOTO_BOOKS_INDEX_KEY);
  ph.books = photoSanitizeBookIndex(raw);
  return ph.books;
}
async function photoPersistActiveMetaAndSettings(){
  return photoBookLocked(async () => {
    const bookId = ph.bookId;
    const key = photoBookKey(bookId);
    const rec = await kvDb("get", key);
    const { files, meta: recMeta } = photoFilterStoredFiles(rec?.files, rec?.meta);
    if(!rec && !ph.notes.length && !ph.stickers.length && !ph.title) return false;
    const meta = ph.meta.length === files.length ? photoBuildMetaList(files, ph.meta) : recMeta;
    const settings = photoCurSettingsObj();
    const recOk = await kvDb("put", key, { ...(rec && typeof rec === "object" ? { name:rec.name } : {}), files, meta, settings });
    if(recOk === false && typeof flash === "function") flash("Browser storage quota full — scrapbook changes may not persist", true);
    if(bookId !== PHOTO_DEFAULT_BOOK_ID){
      const bytes = files.reduce((s, b) => s + (b.size || 0), 0);
      const idx = photoSanitizeBookIndex(await kvDb("get", PHOTO_BOOKS_INDEX_KEY));
      const nextIdx = idx.map(b => b.id === bookId ? { ...b, ...settings, count:files.length, bytes, updatedAt:Date.now() } : b);
      const idxOk = await kvDb("put", PHOTO_BOOKS_INDEX_KEY, nextIdx);
      if(idxOk === false && typeof flash === "function") flash("Browser storage quota full — index update failed", true);
      ph.books = nextIdx;
    }
    return true;
  });
}
function photoSetLayout(id, quiet){
  ph.layout = photoSanitizeLayout(id);
  LS.set("ra_phlayout", ph.layout);
  photoSyncDomAttrs();
  if(ph.urls.length){
    if(ph.i < 0) ph.i = 0;
    photoShow(0);
  }
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(typeof tvWandRender === "function") tvWandRender();
  if(!quiet && typeof flash === "function") flash("Photos Layout: " + PHOTO_LAYOUTS[ph.layout].label);
  return ph.layout;
}
function photoSetFx(id, quiet){
  ph.fx = photoSanitizeFx(id);
  LS.set("ra_phfx", ph.fx);
  photoSyncDomAttrs();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Photos FX: " + PHOTO_FX[ph.fx].label);
  return ph.fx;
}
function photoSetTrans(id, quiet){
  ph.trans = photoSanitizeTrans(id);
  LS.set("ra_phtrans", ph.trans);
  photoSyncDomAttrs();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Photo Transition: " + PHOTO_TRANSITIONS[ph.trans].label);
  return ph.trans;
}
function photoSetEvery(val, quiet){
  ph.every = photoSanitizeEvery(val);
  LS.set("ra_phevery", ph.every);
  ph.at = performance.now();
  ph.track = S.track?.uri || null;
  photoSyncDomAttrs();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  const entry = PH_EVERY.find(e => e[0] === ph.every) || PH_EVERY[4];
  if(!quiet && typeof flash === "function") flash("Photos cadence: " + entry[1]);
  return ph.every;
}
function photoSetPulse(mode, quiet){
  ph.pulse = photoSanitizePulse(mode);
  LS.set("ra_phpulse", ph.pulse);
  photoSyncDomAttrs();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Photo Audio Pulse: " + ph.pulse.toUpperCase());
  return ph.pulse;
}
function photoSetKenBurns(v, quiet){
  ph.kenBurns = !!v;
  ph.motion = ph.kenBurns ? (ph.motion === "still" ? "kb" : ph.motion) : "still";
  LS.set("ra_phkb", ph.kenBurns);
  LS.set("ra_phmotion", ph.motion);
  photoSyncDomAttrs();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Ken Burns Motion: " + (ph.kenBurns ? "ON" : "OFF"));
  return ph.kenBurns;
}
function photoSetSurface(id, quiet){
  ph.surface = photoSanitizeSurface(id);
  LS.set("ra_phsurface", ph.surface);
  let switchedToPolaroid = false;
  if(ph.surface === "milkdrop" && ph.layout === "single"){
    ph.layout = "polaroid";
    LS.set("ra_phlayout", "polaroid");
    switchedToPolaroid = true;
  }
  photoSyncDomAttrs();
  if(switchedToPolaroid && ph.urls.length) photoShow(0);
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  if(typeof photoEnsureMilkDropPreviewReady === "function") photoEnsureMilkDropPreviewReady();
  ph.studioRefresh?.();
  if(typeof tvWandRender === "function") tvWandRender();
  if(typeof vizSyncBar === "function") vizSyncBar();
  if(!quiet && typeof flash === "function"){
    flash(switchedToPolaroid ? "Live MilkDrop surface — switched to Polaroid frames" : ("Backdrop Surface: " + PHOTO_SURFACES[ph.surface].label));
  }
  return ph.surface;
}
function photoSetMotionPaused(v, quiet){
  ph.motionPaused = !!v;
  LS.set("ra_phvidpause", ph.motionPaused);
  photoSyncVideos();
  ph.studioRefresh?.({ placementOnly:true });
  if(typeof tvWandRender === "function") tvWandRender();
  if(!quiet && typeof flash === "function") flash(ph.motionPaused ? "Scrapbook video motion paused" : "Scrapbook video motion resumed");
  return ph.motionPaused;
}
function photoSetFrame(id, quiet){
  ph.frame = photoSanitizeFrame(id);
  LS.set("ra_phframe", ph.frame);
  photoSyncDomAttrs();
  if(ph.on && ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Frame Style: " + PHOTO_FRAMES[ph.frame].label);
  return ph.frame;
}
function photoSetLabels(id, quiet){
  ph.labels = photoSanitizeLabels(id);
  LS.set("ra_phlabels", ph.labels);
  photoSyncDomAttrs();
  if(ph.on && ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Photo Labels: " + PHOTO_LABELS[ph.labels].label);
  return ph.labels;
}
function photoSetMotion(id, quiet){
  ph.motion = photoSanitizeMotion(id, ph.kenBurns);
  ph.kenBurns = ph.motion !== "still";
  LS.set("ra_phmotion", ph.motion);
  LS.set("ra_phkb", ph.kenBurns);
  photoSyncDomAttrs();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Scrapbook Motion: " + PHOTO_MOTIONS[ph.motion].label);
  return ph.motion;
}
function photoSetAccent(id, quiet){
  ph.accent = photoSanitizeAccent(id);
  LS.set("ra_phaccent", ph.accent);
  photoSyncDomAttrs();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(!quiet && typeof flash === "function") flash("Pin & Tape Color: " + PHOTO_ACCENTS[ph.accent].label);
  return ph.accent;
}
function photoSetTitle(titleStr, pos, quiet){
  if(titleStr !== undefined){
    ph.title = photoSanitizeTitle(titleStr);
    LS.set("ra_phtitle", ph.title);
  }
  if(pos !== undefined){
    ph.titlePos = photoSanitizeTitlePos(pos);
    LS.set("ra_phtitlepos", ph.titlePos);
  } else if(titleStr !== undefined && ph.title && ph.titlePos === "off"){
    ph.titlePos = "tl";
    LS.set("ra_phtitlepos", ph.titlePos);
  }
  photoRenderOverlays();
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.({ placementOnly:true });
  if(!quiet && typeof flash === "function") flash(ph.title ? ("Board Title: " + ph.title) : "Board Title updated");
  return { title:ph.title, titlePos:ph.titlePos };
}
function photoApplyVibe(vibeId, quiet){
  const v = Object.hasOwn(PHOTO_VIBES, vibeId) ? PHOTO_VIBES[vibeId] : null;
  if(!v) return null;
  ph.layout = photoSanitizeLayout(v.layout);
  ph.surface = photoSanitizeSurface(v.surface);
  ph.frame = photoSanitizeFrame(v.frame);
  ph.labels = photoSanitizeLabels(v.labels);
  ph.motion = photoSanitizeMotion(v.motion, true);
  ph.kenBurns = ph.motion !== "still";
  ph.fx = photoSanitizeFx(v.fx);
  ph.pulse = photoSanitizePulse(v.pulse);
  ph.every = photoSanitizeEvery(v.every);
  ph.accent = photoSanitizeAccent(v.accent);
  LS.set("ra_phlayout", ph.layout);
  LS.set("ra_phsurface", ph.surface);
  LS.set("ra_phframe", ph.frame);
  LS.set("ra_phlabels", ph.labels);
  LS.set("ra_phmotion", ph.motion);
  LS.set("ra_phkb", ph.kenBurns);
  LS.set("ra_phfx", ph.fx);
  LS.set("ra_phpulse", ph.pulse);
  LS.set("ra_phevery", ph.every);
  LS.set("ra_phaccent", ph.accent);
  if(ph.urls.length && !ph.on && typeof bgUse === "function") bgUse("photo").catch(() => {});
  photoSyncDomAttrs();
  if(ph.urls.length) photoShow(0);
  if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID) photoPersistActiveMetaAndSettings().catch(() => {});
  ph.studioRefresh?.();
  if(typeof tvWandRender === "function") tvWandRender();
  if(!quiet && typeof flash === "function") flash("Scrapbook Vibe: " + v.label);
  return v;
}
function photoSetBright(v){
  ph.bright = Math.round(clampNum(v, 0.3, 1.2, 1.0) * 20) / 20;
  LS.set("ra_phbright", ph.bright);
  photoSyncDomAttrs();
  ph.studioRefresh?.({ placementOnly:true });
  return ph.bright;
}
function photoSetShuffle(v, quiet){
  ph.shuffle = !!v;
  LS.set("ra_phshuf", ph.shuffle);
  ph.studioRefresh?.();
  if(typeof tvWandRender === "function") tvWandRender();
  if(!quiet && typeof flash === "function") flash("Photo Shuffle: " + (ph.shuffle ? "ON" : "OFF"));
  return ph.shuffle;
}

let photoLoadProm = null;
async function photoLoad(force){
  if(ph.loaded && !force) return ph.urls.length;
  if(!force && photoLoadProm) return photoLoadProm;
  const seq = ++ph.loadSeq;
  const run = (async () => {
    await photoBooksList().catch(() => []);
    if(seq !== ph.loadSeq){
      const cur = photoLoadProm;
      return (cur && cur !== run) ? cur.catch(() => ph.urls.length) : ph.urls.length;
    }
    let targetBook = photoSanitizeBookId(ph.bookId);
    let rec = await kvDb("get", photoBookKey(targetBook));
    if(seq !== ph.loadSeq){
      const cur = photoLoadProm;
      return (cur && cur !== run) ? cur.catch(() => ph.urls.length) : ph.urls.length;
    }
    if(targetBook !== PHOTO_DEFAULT_BOOK_ID && (!rec || !Array.isArray(rec.files))){
      targetBook = PHOTO_DEFAULT_BOOK_ID;
      ph.bookId = targetBook;
      LS.set("ra_phbook", PHOTO_DEFAULT_BOOK_ID);
      rec = await kvDb("get", "photos");
      if(seq !== ph.loadSeq){
        const cur = photoLoadProm;
        return (cur && cur !== run) ? cur.catch(() => ph.urls.length) : ph.urls.length;
      }
    }
    const { files, meta: newMeta } = photoFilterStoredFiles(rec?.files, rec?.meta);
    const newUrls = files.map(b => URL.createObjectURL(b));
    if(seq !== ph.loadSeq){
      newUrls.forEach(u => URL.revokeObjectURL(u));
      const cur = photoLoadProm;
      return (cur && cur !== run) ? cur.catch(() => ph.urls.length) : ph.urls.length;
    }
    photoRevokeUrlList(ph.urls);
    ph.urls = newUrls;
    ph.meta = newMeta;
    if(rec?.settings && typeof rec.settings === "object"){
      if(Array.isArray(rec.settings.notes)) ph.notes = photoSanitizeNotes(rec.settings.notes);
      else if(force) ph.notes = [];
      if(Array.isArray(rec.settings.stickers)) ph.stickers = photoSanitizeStickers(rec.settings.stickers);
      else if(force) ph.stickers = [];
    } else if(force){
      ph.notes = [];
      ph.stickers = [];
    }
    ph.n = newUrls.length;
    ph.loaded = true;
    ph.i = ph.n ? Math.max(0, Math.min(ph.i, ph.n - 1)) : -1;
    LS.set("ra_phn", ph.n);
    photoSyncDomAttrs();
    ph.studioRefresh?.();
    return ph.n;
  })();
  photoLoadProm = run;
  try{
    return await run;
  }finally{
    if(photoLoadProm === run) photoLoadProm = null;
  }
}

async function photoAdd(files, opts){
  const rawList = [...(files || [])].slice(0, PHOTO_LIMITS.maxImportBatch * 2);
  const valid = [], validDurs = [], rejList = [];
  let rejected = 0, heicRejected = 0, codecRejected = 0, sizeRejected = 0;
  for(const f of rawList){
    if(valid.length >= PHOTO_LIMITS.maxImportBatch) break;
    const prep = await photoPrepareUpload(f);
    if(prep.ok && prep.file){
      valid.push(prep.file);
      validDurs.push(prep.dur || 0);
    } else {
      rejected++;
      if(prep.reason === "heic") heicRejected++;
      else if(prep.reason === "codec") codecRejected++;
      else if(prep.reason === "too_large") sizeRejected++;
      if(rejList.length < 12) rejList.push({ file:f, reason:prep.reason || "invalid" });
    }
  }
  ph.lastRejected = rejList;
  if(!valid.length){
    flash(heicRejected
      ? "HEIC/HEIF photos aren't supported directly — convert with DayPrep Media Converter"
      : codecRejected
      ? "Unsupported video codec — use DayPrep Media Converter (MP4 H.264 / WebM VP9)"
      : sizeRejected
      ? "File exceeds 30 MB limit — shrink or trim it in DayPrep Media Converter"
      : "No valid media in that pick (jpg, png, webp, gif, avif, bmp, mp4, webm, mov; SVG blocked)");
    ph.studioRefresh?.({ placementOnly:true });
    return { ok:false, added:0, rejected, rejectedReasons:rejList.map(r => r.reason) };
  }
  let res = { ok:false, added:0, rejected };
  let addedBookId = ph.bookId;
  await photoBookLocked(async () => {
    await photoLoad();
    const bookId = ph.bookId;
    addedBookId = bookId;
    const key = photoBookKey(bookId);
    const rec = await kvDb("get", key);
    const { files: prevFiles, meta: prevMeta } = photoFilterStoredFiles(rec?.files, rec?.meta);
    const addMeta = photoBuildMetaList(valid, validDurs.map(d => (d > 0 ? { dur:d } : {})));
    const prevBytes = prevFiles.reduce((s, b) => s + (b.size || 0), 0);
    const addBytes = valid.reduce((s, b) => s + (b.size || 0), 0);
    const nextCount = prevFiles.length + valid.length;
    const totalBytes = prevBytes + addBytes;
    if(nextCount > PHOTO_LIMITS.maxPhotosPerBook){
      flash(`Scrapbook limit is ${PHOTO_LIMITS.maxPhotosPerBook} items (currently ${prevFiles.length}; existing items kept)`);
      res = { ok:false, added:0, rejected };
      return;
    }
    if(totalBytes > PHOTO_LIMITS.maxBookBytes){
      flash("Scrapbook exceeds 96 MB browser storage cap (existing items kept)");
      res = { ok:false, added:0, rejected };
      return;
    }
    const mergedFiles = [...prevFiles, ...valid];
    const mergedMeta = [...prevMeta, ...addMeta];
    const settings = photoCurSettingsObj();
    if(!await kvDb("put", key, { files:mergedFiles, meta:mergedMeta, settings })){
      flash("The browser would not store those items");
      res = { ok:false, added:0, rejected };
      return;
    }
    if(bookId !== PHOTO_DEFAULT_BOOK_ID){
      const idx = photoSanitizeBookIndex(await kvDb("get", PHOTO_BOOKS_INDEX_KEY));
      const nextIdx = idx.map(b => b.id === bookId ? { ...b, ...settings, count:mergedFiles.length, bytes:totalBytes, updatedAt:Date.now() } : b);
      if(await kvDb("put", PHOTO_BOOKS_INDEX_KEY, nextIdx) === false && typeof flash === "function") flash("Scrapbook saved, but index update failed", true);
      ph.books = nextIdx;
    }
    photoRevokeUrlList(ph.urls);
    ph.urls = mergedFiles.map(b => URL.createObjectURL(b));
    ph.meta = mergedMeta;
    ph.n = mergedFiles.length;
    ph.loaded = true;
    LS.set("ra_phn", ph.n);
    ph.i = Math.max(-1, ph.n - valid.length - 1);
    for(let k = Math.max(0, ph.n - valid.length); k < ph.n; k++){
      if(photoIsVideoMeta(ph.meta[k], ph.urls[k])) photoCaptureVideoPoster(ph.urls[k], k);
    }
    res = { ok:true, added:valid.length, rejected, total:ph.n };
  });
  if(!res.ok) return res;
  if(ph.bookId === addedBookId){
    if(opts?.activate !== false){
      const seqBeforeUse = ph.seq;
      await bgUse("photo");
      if(ph.bookId !== addedBookId) return res;
      if(ph.seq === seqBeforeUse) photoShow(1);
    } else if(ph.i < 0){
      ph.i = 0;
    }
    ph.studioRefresh?.();
    if(typeof tvWandRender === "function") tvWandRender();
  }
  const skipNote = res.rejected ? ` (${res.rejected} unsupported skipped — try Convert Media)` : "";
  flash(`${res.total} scrapbook item${res.total === 1 ? "" : "s"} in the backdrop${skipNote}`);
  return res;
}

async function photoBookSave(name, opts){
  const cleanName = photoSanitizeBookName(name);
  if(!cleanName) throw new Error("Enter a valid scrapbook name");
  return photoBookLocked(async () => {
    await photoLoad();
    const srcBookId = ph.bookId;
    const srcKey = photoBookKey(srcBookId);
    const srcRec = await kvDb("get", srcKey);
    const { files, meta: recMeta } = photoFilterStoredFiles(srcRec?.files, srcRec?.meta);
    const meta = ph.meta.length === files.length ? photoBuildMetaList(files, ph.meta) : recMeta;
    if(!files.length) throw new Error("Add at least one photo before saving a scrapbook");
    const bytes = files.reduce((s, b) => s + (b.size || 0), 0);
    if(bytes > PHOTO_LIMITS.maxBookBytes) throw new Error("Scrapbook exceeds 96 MB limit");
    const idx = photoSanitizeBookIndex(await kvDb("get", PHOTO_BOOKS_INDEX_KEY));
    const existing = idx.find(b => b.name.toLowerCase() === cleanName.toLowerCase());
    if(!existing && idx.length >= PHOTO_LIMITS.maxBooks){
      throw new Error(`Scrapbook limit reached (${PHOTO_LIMITS.maxBooks} books)`);
    }
    const otherBytes = idx.reduce((s, b) => s + (existing && b.id === existing.id ? 0 : (b.bytes || 0)), 0);
    if(otherBytes + bytes > PHOTO_LIMITS.maxTotalBooksBytes){
      throw new Error("Scrapbook storage quota reached (256 MB)");
    }
    const id = existing ? existing.id : ("pb_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e6).toString(36));
    const settings = photoCurSettingsObj();
    const itemOk = await kvDb("put", PHOTO_BOOK_PREFIX + id, { name:cleanName, files, meta, settings });
    if(!itemOk) throw new Error("Failed saving scrapbook data");
    const entry = { id, name:cleanName, count:files.length, bytes, ...settings, updatedAt:Date.now() };
    const nextIdx = existing ? idx.map(b => b.id === id ? entry : b) : [entry, ...idx];
    let idxOk = false;
    try{
      idxOk = await kvDb("put", PHOTO_BOOKS_INDEX_KEY, nextIdx);
    }catch(err){
      if(!existing) await kvDb("del", PHOTO_BOOK_PREFIX + id).catch(() => {});
      throw err;
    }
    if(!idxOk){
      if(!existing) await kvDb("del", PHOTO_BOOK_PREFIX + id).catch(() => {});
      throw new Error("Failed updating scrapbook index");
    }
    ph.bookId = id;
    ph.books = nextIdx;
    LS.set("ra_phbook", id);
    if(!opts?.quiet && typeof flash === "function") flash("Saved scrapbook: " + cleanName);
    ph.studioRefresh?.();
    if(typeof fsHudSync === "function") fsHudSync();
    return entry;
  });
}
async function photoUseBook(bookId){
  const target = photoSanitizeBookId(bookId);
  let row = null;
  let loadedBook = target;
  await photoBookLocked(async () => {
    await photoBooksList();
    row = ph.books.find(b => b.id === target) || null;
    if(target !== PHOTO_DEFAULT_BOOK_ID && !row) throw new Error("Scrapbook not found");
    ph.bookId = target;
    LS.set("ra_phbook", target);
    if(row){
      photoSyncSettingsToBook(row);
    }
    ph.i = -1;
    await photoLoad(true);
    loadedBook = ph.bookId;
  });
  if(ph.bookId !== loadedBook) return ph.urls.length;
  if(ph.urls.length){
    await bgUse("photo");
    if(ph.bookId !== loadedBook) return ph.urls.length;
    photoShow(0);
    if(typeof flash === "function") flash("Scrapbook: " + (row ? row.name : "Current Roll"));
  } else {
    photoSyncDomAttrs();
    ph.studioRefresh?.();
  }
  return ph.urls.length;
}
async function photoBookRename(bookId, newName){
  const target = photoSanitizeBookId(bookId);
  if(target === PHOTO_DEFAULT_BOOK_ID) throw new Error("Cannot rename default roll");
  const cleanName = photoSanitizeBookName(newName);
  if(!cleanName) throw new Error("Enter a valid scrapbook name");
  return photoBookLocked(async () => {
    const idx = photoSanitizeBookIndex(await kvDb("get", PHOTO_BOOKS_INDEX_KEY));
    if(!idx.some(b => b.id === target)) throw new Error("Scrapbook not found");
    if(idx.some(b => b.id !== target && b.name.toLowerCase() === cleanName.toLowerCase())){
      throw new Error("A scrapbook with that name already exists");
    }
    const nextIdx = idx.map(b => b.id === target ? { ...b, name:cleanName, updatedAt:Date.now() } : b);
    const ok = await kvDb("put", PHOTO_BOOKS_INDEX_KEY, nextIdx);
    if(!ok) throw new Error("Failed renaming scrapbook");
    ph.books = nextIdx;
    ph.studioRefresh?.();
    if(typeof fsHudSync === "function") fsHudSync();
    return true;
  });
}
async function photoBookDelete(bookId){
  const target = photoSanitizeBookId(bookId);
  if(target === PHOTO_DEFAULT_BOOK_ID) return false;
  let becameEmptyOnActive = false;
  let activeHasPhotos = false;
  await photoBookLocked(async () => {
    const idx = photoSanitizeBookIndex(await kvDb("get", PHOTO_BOOKS_INDEX_KEY));
    const nextIdx = idx.filter(b => b.id !== target);
    if(await kvDb("put", PHOTO_BOOKS_INDEX_KEY, nextIdx) === false && typeof flash === "function") flash("Failed saving scrapbook index", true);
    await kvDb("del", PHOTO_BOOK_PREFIX + target).catch(() => {});
    ph.books = nextIdx;
    if(ph.bookId === target){
      ph.bookId = PHOTO_DEFAULT_BOOK_ID;
      LS.set("ra_phbook", PHOTO_DEFAULT_BOOK_ID);
      ph.i = -1;
      await photoLoad(true);
      becameEmptyOnActive = ph.on && !ph.urls.length;
      activeHasPhotos = ph.on && !!ph.urls.length;
    }
  });
  if(ph.bookId === PHOTO_DEFAULT_BOOK_ID){
    if(becameEmptyOnActive) await bgUse("milk");
    else if(activeHasPhotos) photoShow(1);
  }
  ph.studioRefresh?.();
  if(typeof fsHudSync === "function") fsHudSync();
  return true;
}
async function photoRemoveAt(idx){
  const pos = Math.trunc(Number(idx));
  if(!Number.isFinite(pos) || pos < 0) return false;
  let emptyAfter = false;
  let removedBookId = ph.bookId;
  await photoBookLocked(async () => {
    const bookId = ph.bookId;
    removedBookId = bookId;
    const key = photoBookKey(bookId);
    const rec = await kvDb("get", key);
    const { files, meta: recMeta } = photoFilterStoredFiles(rec?.files, rec?.meta);
    const meta = (ph.bookId === bookId && ph.meta.length === files.length) ? photoBuildMetaList(files, ph.meta) : recMeta;
    if(pos >= files.length) return;
    files.splice(pos, 1);
    meta.splice(pos, 1);
    const settings = photoCurSettingsObj();
    if(await kvDb("put", key, { ...(rec && typeof rec === "object" ? { name:rec.name } : {}), files, meta, settings }) === false){
      if(typeof flash === "function") flash("Browser storage quota full — removal failed", true);
      return;
    }
    if(bookId !== PHOTO_DEFAULT_BOOK_ID){
      const bytes = files.reduce((s, b) => s + (b.size || 0), 0);
      const bIdx = photoSanitizeBookIndex(await kvDb("get", PHOTO_BOOKS_INDEX_KEY));
      const nextIdx = bIdx.map(b => b.id === bookId ? { ...b, ...settings, count:files.length, bytes, updatedAt:Date.now() } : b);
      if(await kvDb("put", PHOTO_BOOKS_INDEX_KEY, nextIdx) === false && typeof flash === "function") flash("Failed saving scrapbook index", true);
      ph.books = nextIdx;
    }
    photoRevokeUrlList(ph.urls);
    ph.urls = files.map(b => URL.createObjectURL(b));
    ph.meta = meta;
    ph.n = files.length;
    ph.loaded = true;
    LS.set("ra_phn", ph.n);
    if(!ph.n){ ph.i = -1; emptyAfter = true; }
    else if(ph.i >= ph.n) ph.i = ph.n - 1;
    if(ph.selectedIdx === pos) ph.selectedIdx = ph.n ? Math.max(0, ph.i) : -1;
    else if(ph.selectedIdx > pos) ph.selectedIdx--;
  });
  if(ph.bookId === removedBookId){
    if(emptyAfter){
      photoClearStageEl($("#phstage"));
      for(const id of ["#ph0", "#ph1"]){
        const im = $(id);
        if(im){ im.onload = null; im.onerror = null; im.classList?.remove?.("on"); im.removeAttribute?.("src"); }
      }
      for(const id of ["#phv0", "#phv1"]){
        const vd = $(id);
        if(vd){ try{ vd.pause?.(); vd.onloadeddata = null; vd.onerror = null; vd.classList?.remove?.("on"); vd.removeAttribute?.("src"); vd.load?.(); }catch{} }
      }
      if(ph.arrange) photoArrangeSet(false);
      if(ph.on) await bgUse("milk");
    } else if(ph.urls.length){
      photoShow(0);
    }
    ph.studioRefresh?.();
  }
  return true;
}
async function photoSetCaption(idx, caption){
  const pos = Math.trunc(Number(idx));
  if(!Number.isFinite(pos) || pos < 0 || pos >= ph.meta.length) return false;
  ph.meta[pos] = { ...(ph.meta[pos] || { name:"Photo " + (pos + 1) }), caption:photoSanitizeCaption(caption) };
  if(ph.on){
    if(ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
    photoRenderOverlays();
  }
  ph.studioRefresh?.();
  await photoPersistActiveMetaAndSettings().catch(() => {});
  return true;
}
async function photoSetDate(idx, dateStr){
  const pos = Math.trunc(Number(idx));
  if(!Number.isFinite(pos) || pos < 0 || pos >= ph.meta.length) return false;
  ph.meta[pos] = { ...(ph.meta[pos] || { name:"Photo " + (pos + 1) }), date:photoSanitizeDate(dateStr) };
  if(ph.on){
    if(ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
    photoRenderOverlays();
  }
  ph.studioRefresh?.({ placementOnly:true });
  await photoPersistActiveMetaAndSettings().catch(() => {});
  return true;
}
function photoSetFocus(idx, focusId){
  const pos = Math.trunc(Number(idx));
  if(!Number.isFinite(pos) || pos < 0 || pos >= ph.meta.length) return false;
  const f = photoSanitizeFocus(focusId);
  ph.meta[pos] = { ...(ph.meta[pos] || { name:"Photo " + (pos + 1) }), focus:f };
  if(ph.on && ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
  ph.studioRefresh?.();
  photoSchedulePersist();
  return f;
}
function photoTogglePin(idx){
  const pos = Math.trunc(Number(idx));
  if(!Number.isFinite(pos) || pos < 0 || pos >= ph.meta.length) return false;
  const next = !ph.meta[pos].pinned;
  ph.meta[pos] = { ...(ph.meta[pos] || { name:"Photo " + (pos + 1) }), pinned:next };
  if(ph.on && ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
  ph.studioRefresh?.();
  photoSchedulePersist();
  if(typeof flash === "function") flash(next ? "Pinned photo onto board" : "Unpinned photo");
  return next;
}
function photoSetPlacement(idx, patch, opts){
  const pos = Math.trunc(Number(idx));
  if(!Number.isFinite(pos) || pos < 0 || pos >= ph.meta.length || !patch || typeof patch !== "object") return null;
  const cur = ph.meta[pos] || { name:"Photo " + (pos + 1) };
  const next = { ...cur };
  if(Object.hasOwn(patch, "x")) next.x = patch.x === null ? null : Math.round(clampNum(patch.x, 8, 92, 50) * 10) / 10;
  if(Object.hasOwn(patch, "y")) next.y = patch.y === null ? null : Math.round(clampNum(patch.y, 10, 90, 50) * 10) / 10;
  if(Object.hasOwn(patch, "rot")) next.rot = patch.rot === null ? null : Math.round(clampNum(patch.rot, -30, 30, 0) * 10) / 10;
  if(Object.hasOwn(patch, "scale")) next.scale = patch.scale === null ? null : Math.round(clampNum(patch.scale, 0.6, 1.6, 1) * 100) / 100;
  if(Object.hasOwn(patch, "z")) next.z = patch.z === null ? null : Math.max(1, Math.min(40, Math.trunc(Number(patch.z) || 6)));
  ph.meta[pos] = next;
  if(ph.on && ph.layout !== "single" && !opts?.skipStageRender) photoRenderStageInto($("#phstage"), ph.layout, false);
  ph.studioRefresh?.({ placementOnly:true });
  if(opts?.persist !== false){
    if(opts?.immediate) photoPersistActiveMetaAndSettings().catch(() => {});
    else photoSchedulePersist();
  }
  return next;
}
function photoResetPlacements(){
  for(let k = 0; k < ph.meta.length; k++){
    ph.meta[k] = { ...ph.meta[k], x:null, y:null, rot:null, scale:null, z:null };
  }
  for(let k = 0; k < ph.notes.length; k++){
    const [defX, defY] = photoDefaultNoteSpot(k);
    ph.notes[k] = { ...ph.notes[k], x:defX, y:defY, rot:(k % 2 ? 1 : -1) * 3 };
  }
  for(let k = 0; k < ph.stickers.length; k++){
    const spot = photoDefaultStickerSpot(k);
    ph.stickers[k] = { ...ph.stickers[k], x:spot[0], y:spot[1], rot:spot[2], scale:1 };
  }
  if(ph.on && ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
  photoRenderOverlays();
  ph.studioRefresh?.();
  photoPersistActiveMetaAndSettings().catch(() => {});
  if(typeof flash === "function") flash("Scrapbook print positions reset");
}
async function photoMoveIndex(fromIdx, toIdx){
  const a = Math.trunc(Number(fromIdx)), b = Math.trunc(Number(toIdx));
  if(!Number.isFinite(a) || !Number.isFinite(b) || a === b || a < 0 || b < 0) return false;
  let moved = false;
  let movedBookId = ph.bookId;
  await photoBookLocked(async () => {
    const bookId = ph.bookId;
    movedBookId = bookId;
    const key = photoBookKey(bookId);
    const rec = await kvDb("get", key);
    const { files, meta: recMeta } = photoFilterStoredFiles(rec?.files, rec?.meta);
    const meta = (ph.bookId === bookId && ph.meta.length === files.length) ? photoBuildMetaList(files, ph.meta) : recMeta;
    if(a >= files.length || b >= files.length) return;
    const [mf] = files.splice(a, 1);
    const [mm] = meta.splice(a, 1);
    files.splice(b, 0, mf);
    meta.splice(b, 0, mm);
    const settings = photoCurSettingsObj();
    if(await kvDb("put", key, { ...(rec && typeof rec === "object" ? { name:rec.name } : {}), files, meta, settings }) === false){
      if(typeof flash === "function") flash("Browser storage quota full — reorder failed", true);
      return;
    }
    photoRevokeUrlList(ph.urls);
    ph.urls = files.map(f => URL.createObjectURL(f));
    ph.meta = meta;
    ph.n = files.length;
    if(ph.i === a) ph.i = b;
    else if(a < b && ph.i > a && ph.i <= b) ph.i--;
    else if(b < a && ph.i >= b && ph.i < a) ph.i++;
    if(ph.selectedIdx === a) ph.selectedIdx = b;
    else if(a < b && ph.selectedIdx > a && ph.selectedIdx <= b) ph.selectedIdx--;
    else if(b < a && ph.selectedIdx >= b && ph.selectedIdx < a) ph.selectedIdx++;
    moved = true;
  });
  if(moved && ph.bookId === movedBookId){
    photoShow(0);
    ph.studioRefresh?.();
  }
  return moved;
}
function photoNoteAdd(text, color){
  if(ph.notes.length >= 6){
    if(typeof flash === "function") flash("Sticky notes limit reached (6 per scrapbook)");
    return null;
  }
  const clean = String(text ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
  if(!clean) return null;
  const idx = ph.notes.length;
  const [defX, defY] = photoDefaultNoteSpot(idx);
  const note = {
    id: "pn_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e4).toString(36),
    text: clean,
    color: photoSanitizeNoteColor(color),
    x: defX,
    y: defY,
    rot: (idx % 2 ? 1 : -1) * (2 + (idx % 4))
  };
  ph.notes = [...ph.notes, note];
  ph.selectedNoteId = note.id;
  if(ph.layout === "single" || ph.layout === "grid" || ph.layout === "filmstrip"){
    photoSetLayout("polaroid", true);
  } else {
    photoRenderOverlays();
    ph.studioRefresh?.();
  }
  photoPersistActiveMetaAndSettings().catch(() => {});
  return note;
}
function photoNoteUpdate(id, patch){
  const pos = ph.notes.findIndex(n => n.id === id);
  if(pos < 0 || !patch || typeof patch !== "object") return null;
  const cur = ph.notes[pos];
  const next = { ...cur };
  if(Object.hasOwn(patch, "text")){
    const clean = String(patch.text ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
    if(!clean) return photoNoteRemove(id);
    next.text = clean;
  }
  if(Object.hasOwn(patch, "color")) next.color = photoSanitizeNoteColor(patch.color);
  if(Object.hasOwn(patch, "x")) next.x = Math.round(clampNum(patch.x, 8, 92, cur.x) * 10) / 10;
  if(Object.hasOwn(patch, "y")) next.y = Math.round(clampNum(patch.y, 10, 90, cur.y) * 10) / 10;
  if(Object.hasOwn(patch, "rot")) next.rot = Math.round(clampNum(patch.rot, -18, 18, cur.rot) * 10) / 10;
  const copy = ph.notes.slice();
  copy[pos] = next;
  ph.notes = copy;
  photoRenderOverlays();
  ph.studioRefresh?.({ placementOnly:true });
  photoSchedulePersist();
  return next;
}
function photoNoteRemove(id){
  const prevLen = ph.notes.length;
  ph.notes = ph.notes.filter(n => n.id !== id);
  if(ph.selectedNoteId === id) ph.selectedNoteId = "";
  if(ph.notes.length === prevLen) return false;
  photoRenderOverlays();
  ph.studioRefresh?.();
  photoPersistActiveMetaAndSettings().catch(() => {});
  return true;
}
function photoStickerAdd(kind = "pin", opts = {}){
  const k = PHOTO_STICKERS[kind] ? kind : "pin";
  if(ph.stickers.length >= PHOTO_STICKER_MAX){
    if(typeof flash === "function") flash(`Stickers limit reached (${PHOTO_STICKER_MAX} per scrapbook)`);
    return null;
  }
  const idx = ph.stickers.length;
  const spot = photoDefaultStickerSpot(idx);
  const stk = {
    id: "ps_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e4).toString(36),
    kind: k,
    x: Math.round(clampNum(opts.x, 6, 94, spot[0]) * 10) / 10,
    y: Math.round(clampNum(opts.y, 8, 92, spot[1]) * 10) / 10,
    rot: Math.round(clampNum(opts.rot, -28, 28, spot[2]) * 10) / 10,
    scale: Math.round(clampNum(opts.scale, 0.7, 1.5, 1) * 100) / 100
  };
  ph.stickers = [...ph.stickers, stk];
  ph.selectedStickerId = stk.id;
  ph.selectedNoteId = "";
  photoRenderOverlays();
  ph.studioRefresh?.();
  photoPersistActiveMetaAndSettings().catch(() => {});
  return stk;
}
function photoStickerUpdate(id, patch){
  const pos = ph.stickers.findIndex(s => s.id === id);
  if(pos < 0 || !patch || typeof patch !== "object") return null;
  const cur = ph.stickers[pos];
  const next = { ...cur };
  if(Object.hasOwn(patch, "kind") && PHOTO_STICKERS[patch.kind]) next.kind = patch.kind;
  if(Object.hasOwn(patch, "x")) next.x = Math.round(clampNum(patch.x, 6, 94, cur.x) * 10) / 10;
  if(Object.hasOwn(patch, "y")) next.y = Math.round(clampNum(patch.y, 8, 92, cur.y) * 10) / 10;
  if(Object.hasOwn(patch, "rot")) next.rot = Math.round(clampNum(patch.rot, -28, 28, cur.rot) * 10) / 10;
  if(Object.hasOwn(patch, "scale")) next.scale = Math.round(clampNum(patch.scale, 0.7, 1.5, cur.scale) * 100) / 100;
  const copy = ph.stickers.slice();
  copy[pos] = next;
  ph.stickers = copy;
  photoRenderOverlays();
  ph.studioRefresh?.({ placementOnly:true });
  photoSchedulePersist();
  return next;
}
function photoStickerRemove(id){
  const prevLen = ph.stickers.length;
  ph.stickers = ph.stickers.filter(s => s.id !== id);
  if(ph.selectedStickerId === id) ph.selectedStickerId = "";
  if(ph.stickers.length === prevLen) return false;
  photoRenderOverlays();
  ph.studioRefresh?.();
  photoPersistActiveMetaAndSettings().catch(() => {});
  return true;
}
function photoOpenStickerMenu(ev, stickerId){
  if(typeof showMenu !== "function") return;
  const st = ph.stickers.find(s => s.id === stickerId);
  if(!st) return;
  const meta = PHOTO_STICKERS[st.kind] || PHOTO_STICKERS.pin;
  showMenu(ev, [
    { hd:meta.label.toUpperCase() },
    { label:"Rotate Left (-15°)", stay:true, fn:() => photoStickerUpdate(stickerId, { rot: Math.max(-28, st.rot - 15) }) },
    { label:"Rotate Right (+15°)", stay:true, fn:() => photoStickerUpdate(stickerId, { rot: Math.min(28, st.rot + 15) }) },
    { label:"Larger (+15%)", stay:true, fn:() => photoStickerUpdate(stickerId, { scale: Math.min(1.5, st.scale + 0.15) }) },
    { label:"Smaller (-15%)", stay:true, fn:() => photoStickerUpdate(stickerId, { scale: Math.max(0.7, st.scale - 0.15) }) },
    { sub:"Swap Sticker Stamp", items:() => Object.values(PHOTO_STICKERS).map(k => ({
      label:k.label,
      on:() => (ph.stickers.find(x => x.id === stickerId)?.kind === k.id),
      stay:true,
      fn:() => photoStickerUpdate(stickerId, { kind:k.id })
    })) },
    { label:ph.arrange ? "Done Arranging" : "Arrange Scrapbook…", fn:() => photoArrangeSet(!ph.arrange) },
    { hr:1 },
    { label:"Remove Sticker", fn:() => photoStickerRemove(stickerId) }
  ], null, { ignoreShutBy:true });
}
const PHOTO_POSTER_DIMS = {
  landscape: [1600, 900],
  story: [1080, 1920],
  jcard: [1600, 1040]
};
const PHOTO_ACCENT_HEX = {
  classic:"#ef4444", gold:"#f59e0b", blush:"#f472b6", sage:"#34d399", sky:"#38bdf8", kraft:"#d97706"
};
const PHOTO_FX_FILTERS = {
  none:"none",
  film:"contrast(1.06) saturate(1.12) sepia(0.14)",
  vhs:"contrast(1.1) saturate(1.26) hue-rotate(-6deg)",
  crt:"contrast(1.14) saturate(1.2) brightness(1.03)",
  duotone:"saturate(1.42) contrast(1.12) hue-rotate(-14deg)",
  vignette:"contrast(1.08) saturate(0.95)"
};
const PHOTO_SURFACE_PALETTE = {
  classic:["#121624","#0b0e18","#26304d"],
  linen:["#ede4d3","#ded0b8","#cbb899"],
  cork:["#b8824e","#946032","#6c421e"],
  wood:["#7a5131","#54341d","#3b2210"],
  pastel:["#dbeafe","#f5d0fe","#bae6fd"],
  botanical:["#d7e5d2","#b8cfaf","#7ea67a"],
  midnight:["#090d1a","#151c36","#05070e"],
  blur:["#181c2c","#0f1422","#2a3556"],
  milkdrop:["#11152c","#2d1646","#0b2a3c"]
};
const PHOTO_NOTE_FILLS = {
  butter:["#fef08a","#422006"],
  blush:["#fbcfe8","#500724"],
  sage:["#bbf7d0","#052e16"],
  sky:["#bae6fd","#082f49"],
  cream:["#fef3c7","#451a03"]
};
function photoWrapCanvasText(ctx, text, maxW, maxLines = 4){
  const words = String(text ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if(!words.length) return [];
  const lines = [];
  let cur = words[0];
  for(let i = 1; i < words.length; i++){
    const next = cur + " " + words[i];
    const w = ctx?.measureText?.(next)?.width ?? (next.length * 8);
    if(w <= maxW) cur = next;
    else {
      lines.push(cur);
      if(lines.length >= maxLines) return lines;
      cur = words[i];
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}
function photoCoverCropRect(srcW, srcH, dstW, dstH, focus = "center"){
  const sw0 = Math.max(1, Number(srcW) || 1), sh0 = Math.max(1, Number(srcH) || 1);
  const dstRatio = Math.max(0.01, dstW) / Math.max(0.01, dstH);
  const srcRatio = sw0 / sh0;
  let sx = 0, sy = 0, sw = sw0, sh = sh0;
  if(srcRatio > dstRatio){
    sw = sh0 * dstRatio;
    const freeX = sw0 - sw;
    const fx = focus.includes("left") || focus === "tl" || focus === "bl" ? 0.15
      : focus.includes("right") || focus === "tr" || focus === "br" ? 0.85 : 0.5;
    sx = freeX * fx;
  } else if(srcRatio < dstRatio){
    sh = sw0 / dstRatio;
    const freeY = sh0 - sh;
    const fy = focus.includes("top") || focus === "tl" || focus === "tr" ? 0.15
      : focus.includes("bottom") || focus === "bl" || focus === "br" ? 0.85 : 0.5;
    sy = freeY * fy;
  }
  return { sx, sy, sw, sh };
}
function photoMilkPresetLabel(){
  return (Array.isArray(presetNames) && presetNames[pIdx]) ? String(presetNames[pIdx]) : "Butterchurn";
}
function photoDrawMilkFallbackCanvas(ctx, w, h, accentHex = "#5ef2ff"){
  ctx.save?.();
  if(typeof ctx.createRadialGradient === "function"){
    const rg = ctx.createRadialGradient(w * 0.48, h * 0.46, Math.min(w, h) * 0.04, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    rg.addColorStop?.(0, accentHex);
    rg.addColorStop?.(0.38, "#3b175f");
    rg.addColorStop?.(1, "#090d1a");
    ctx.fillStyle = rg;
  } else {
    ctx.fillStyle = "#161032";
  }
  ctx.fillRect?.(0, 0, w, h);
  ctx.strokeStyle = "rgba(94,242,255,0.28)";
  ctx.lineWidth = Math.max(1.5, Math.round(Math.min(w, h) * 0.004));
  for(let r = 0; r < 5; r++){
    ctx.beginPath?.();
    for(let i = 0; i <= 40; i++){
      const x = (i / 40) * w;
      const y = h * (0.28 + r * 0.11) + Math.sin(i * 0.45 + r * 1.1) * (h * 0.045);
      if(i === 0) ctx.moveTo?.(x, y); else ctx.lineTo?.(x, y);
    }
    ctx.stroke?.();
  }
  ctx.restore?.();
}
function photoEnsureMilkDropPreviewReady(){
  if(ph.surface !== "milkdrop") return;
  if(!viz && !viz2d && typeof initViz === "function" && !(typeof mgb === "object" && mgb?.on)){
    initViz().catch?.(() => {});
  }
}
function photoResolveMilkCanvas(now, forceRender){
  const milkRunningElsewhere = !!(viz && !cyber?.on && !mgb?.on && (wall || fill || stage || vis?.viz));
  if(viz && (forceRender || (!milkRunningElsewhere && !mgb?.on))){
    try{
      viz.render();
      if(calm && typeof outLim?.step === "function") outLim.step($("#mdc"), $("#mdo"));
    }catch{}
  } else if(viz2d && !viz && (forceRender || (!milkRunningElsewhere && !mgb?.on)) && typeof renderViz2d === "function"){
    try{ renderViz2d(now); }catch{}
  }
  const mdc = $("#mdc"), mdo = $("#mdo");
  if(calm || !viz){
    return ((viz2d || (calm && viz)) && mdo && mdo.width > 0 && mdo.height > 0) ? mdo : null;
  }
  return (viz && mdc && mdc.width > 0 && mdc.height > 0) ? mdc : null;
}
function photoStudioPreviewMilkTick(now){
  const pv = $("#phs_prev_milk");
  if(!pv || !$("#setup")?.classList?.contains?.("show") || ph.surface !== "milkdrop") return;
  if(now - (ph.milkPrevAt || 0) < 100) return;
  ph.milkPrevAt = now;
  const g = pv.getContext?.("2d");
  if(!g) return;
  if(pv.width !== 320 || pv.height !== 180){ pv.width = 320; pv.height = 180; }
  const src = photoResolveMilkCanvas(now, false);
  if(src){
    try{ g.drawImage(src, 0, 0, pv.width, pv.height); return; }catch{}
  }
  photoDrawMilkFallbackCanvas(g, pv.width, pv.height, PHOTO_ACCENT_HEX[ph.accent] || "#5ef2ff");
}
function photoCaptureLiveVideoEl(url){
  if(typeof document === "undefined" || !url) return null;
  const vids = document.querySelectorAll?.("#phbg > video, #phstage video, #phs_prev video") || [];
  for(const v of vids){
    try{
      const srcAttr = v.getAttribute?.("src") || "";
      if((srcAttr === url || v.src === url || v.currentSrc === url) && (v.readyState >= 2) && (v.videoWidth > 0 && v.videoHeight > 0)){
        const maxW = 1280, maxH = 720;
        const sc = Math.min(1, maxW / v.videoWidth, maxH / v.videoHeight);
        const cv = document.createElement("canvas");
        cv.width = Math.max(16, Math.round(v.videoWidth * sc));
        cv.height = Math.max(16, Math.round(v.videoHeight * sc));
        const g = cv.getContext?.("2d");
        if(g){
          g.drawImage(v, 0, 0, cv.width, cv.height);
          return cv;
        }
      }
    }catch{}
  }
  return null;
}
function photoLoadCanvasImg(url){
  if(!url || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise(resolve => {
    let done = false;
    const img = new Image();
    try{ if(/^https?:/i.test(url)) img.crossOrigin = "anonymous"; }catch{}
    const fin = res => {
      if(done) return;
      done = true;
      clearTimeout(tmr);
      resolve(res);
    };
    const tmr = setTimeout(() => fin(null), 2500);
    img.onload = () => fin((img.naturalWidth || img.width) > 0 ? img : null);
    img.onerror = () => fin(null);
    img.src = url;
  });
}
async function photoLoadCanvasMedia(url, meta){
  if(!url) return null;
  if(photoIsVideoMeta(meta, url)){
    const live = photoCaptureLiveVideoEl(url);
    if(live) return live;
    let dataUrl = ph.posters?.get?.(url)?.dataUrl || "";
    if(!dataUrl) dataUrl = await photoCaptureVideoPoster(url);
    if(dataUrl) return photoLoadCanvasImg(dataUrl);
    return null;
  }
  return photoLoadCanvasImg(url);
}
function photoDrawSurfaceCanvas(ctx, w, h, surfId, accentHex){
  if(surfId === "milkdrop"){
    let drewLive = false;
    const src = photoResolveMilkCanvas(performance?.now?.() || 0, true);
    if(src && typeof ctx.drawImage === "function"){
      try{ ctx.drawImage(src, 0, 0, w, h); drewLive = true; }catch{}
    }
    if(!drewLive) photoDrawMilkFallbackCanvas(ctx, w, h, accentHex);
    ctx.save?.();
    ctx.fillStyle = "rgba(6,8,16,0.22)";
    ctx.fillRect?.(0, 0, w, h);
    ctx.restore?.();
    return;
  }
  const [c0, c1, c2] = PHOTO_SURFACE_PALETTE[surfId] || PHOTO_SURFACE_PALETTE.classic;
  ctx.save?.();
  let bg = c0;
  if(typeof ctx.createLinearGradient === "function"){
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop?.(0, c0);
    g.addColorStop?.(0.55, c1);
    g.addColorStop?.(1, c2);
    bg = g;
  }
  ctx.fillStyle = bg;
  ctx.fillRect?.(0, 0, w, h);
  if(surfId === "linen"){
    ctx.strokeStyle = "rgba(120,96,64,0.08)";
    ctx.lineWidth = 1;
    for(let x = 0; x < w; x += 18){ ctx.beginPath?.(); ctx.moveTo?.(x, 0); ctx.lineTo?.(x, h); ctx.stroke?.(); }
    for(let y = 0; y < h; y += 18){ ctx.beginPath?.(); ctx.moveTo?.(0, y); ctx.lineTo?.(w, y); ctx.stroke?.(); }
  } else if(surfId === "cork"){
    for(let i = 0; i < 220; i++){
      const rx = ((i * 97 + 19) % 997) / 997 * w;
      const ry = ((i * 53 + 41) % 991) / 991 * h;
      ctx.fillStyle = i % 2 ? "rgba(62,36,14,0.16)" : "rgba(255,224,185,0.14)";
      ctx.fillRect?.(rx, ry, 3 + (i % 4), 2 + (i % 3));
    }
  } else if(surfId === "wood"){
    for(let y = 0; y < h; y += 44){
      ctx.fillStyle = (y / 44) % 2 ? "rgba(255,210,160,0.05)" : "rgba(24,12,4,0.09)";
      ctx.fillRect?.(0, y, w, 24);
    }
  } else if(surfId === "botanical"){
    ctx.fillStyle = "rgba(74,124,89,0.18)";
    ctx.beginPath?.(); ctx.arc?.(w * 0.08, h * 0.1, w * 0.16, 0, Math.PI * 2); ctx.fill?.();
    ctx.beginPath?.(); ctx.arc?.(w * 0.92, h * 0.88, w * 0.18, 0, Math.PI * 2); ctx.fill?.();
  } else if(surfId === "midnight" || surfId === "blur"){
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = accentHex;
    ctx.beginPath?.(); ctx.arc?.(w * 0.25, h * 0.22, Math.min(w, h) * 0.35, 0, Math.PI * 2); ctx.fill?.();
    ctx.beginPath?.(); ctx.arc?.(w * 0.8, h * 0.78, Math.min(w, h) * 0.3, 0, Math.PI * 2); ctx.fill?.();
  }
  ctx.restore?.();
}
function photoPosterCardSpots(layout, count, W, H, isStory){
  if(layout === "single" || count <= 1){
    const bw = Math.round(W * (isStory ? 0.82 : 0.68));
    const bh = Math.round(H * (isStory ? 0.56 : 0.74));
    return [{ cx:W * 0.5, cy:H * 0.5, w:bw, h:bh, rot:0, z:5 }];
  }
  if(layout === "grid"){
    const cols = isStory ? (count <= 2 ? 1 : 2) : (count <= 4 ? 2 : 3);
    const rows = Math.ceil(count / cols);
    const padX = Math.round(W * 0.08), padY = Math.round(H * 0.14);
    const gap = Math.round(Math.min(W, H) * 0.028);
    const cellW = Math.round((W - padX * 2 - gap * (cols - 1)) / cols);
    const cellH = Math.round((H - padY * 2 - gap * (rows - 1)) / rows);
    return Array.from({ length: count }, (_, k) => {
      const c = k % cols, r = Math.floor(k / cols);
      return { cx: padX + cellW * 0.5 + c * (cellW + gap), cy: padY + cellH * 0.5 + r * (cellH + gap), w: cellW, h: cellH, rot: 0, z: k + 1 };
    });
  }
  if(layout === "filmstrip"){
    const pad = Math.round(Math.min(W, H) * 0.06);
    const gap = Math.round(Math.min(W, H) * 0.02);
    if(isStory){
      const cardW = Math.round(W * 0.76);
      const cardH = Math.round((H - pad * 3 - gap * (count - 1)) / Math.max(1, count));
      return Array.from({ length: count }, (_, k) => ({ cx:W * 0.5, cy:pad * 1.5 + cardH * 0.5 + k * (cardH + gap), w:cardW, h:cardH, rot:0, z:k + 1 }));
    }
    const cardW = Math.round((W - pad * 2 - gap * (count - 1)) / Math.max(1, count));
    const cardH = Math.round(H * 0.62);
    return Array.from({ length: count }, (_, k) => ({ cx:pad + cardW * 0.5 + k * (cardW + gap), cy:H * 0.5, w:cardW, h:cardH, rot:0, z:k + 1 }));
  }
  const presets = isStory
    ? [[32,27,-6],[70,30,5],[31,58,4],[68,61,-5],[50,43,-2],[52,77,3]]
    : [[26,34,-6],[52,29,4],[75,36,-4],[33,66,5],[63,68,-5],[48,48,2]];
  const baseW = Math.round(W * (isStory ? (count <= 2 ? 0.64 : 0.44) : (count <= 2 ? 0.38 : 0.28)));
  const baseH = Math.round(baseW * 1.12);
  return Array.from({ length: count }, (_, k) => {
    const p = presets[k % presets.length];
    return { cx:(p[0] / 100) * W, cy:(p[1] / 100) * H, w:baseW, h:baseH, rot:p[2], z:k + 1 };
  });
}
function photoDrawCardCanvas(ctx, spec, opts){
  const { frame, accentHex, fx, layout, bright } = opts;
  ctx.save?.();
  ctx.translate?.(spec.cx, spec.cy);
  ctx.rotate?.((spec.rot * Math.PI) / 180);
  const w = spec.w, h = spec.h;
  const x0 = -w / 2, y0 = -h / 2;
  ctx.shadowColor = "rgba(0,0,0,0.42)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  const isVintage = frame === "vintage";
  const isClean = frame === "clean";
  const isGallery = frame === "gallery";
  const isTape = frame === "tape";
  const pad = isClean ? 3 : isGallery ? Math.round(Math.min(w, h) * 0.08) : Math.round(Math.min(w, h) * 0.048);
  const hasCap = !!spec.caption || !!spec.date;
  const foot = isClean ? 0 : (hasCap || layout === "polaroid" || layout === "pinboard" ? Math.round(h * 0.16) : pad);
  ctx.fillStyle = isClean ? "#0f172a" : isVintage ? "#f6ebd4" : "#ffffff";
  ctx.fillRect?.(x0, y0, w, h);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  if(!isClean){
    ctx.strokeStyle = isVintage ? "#c7b18a" : "rgba(15,23,42,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect?.(x0, y0, w, h);
  }
  const ix = x0 + pad, iy = y0 + pad, iw = Math.max(12, w - pad * 2), ih = Math.max(12, h - pad - Math.max(pad, foot));
  ctx.save?.();
  ctx.beginPath?.(); ctx.rect?.(ix, iy, iw, ih); ctx.clip?.();
  if(typeof ctx.filter !== "undefined"){
    const f0 = PHOTO_FX_FILTERS[fx] || "none";
    const br = bright && Math.abs(bright - 1) > 0.02 ? ` brightness(${bright.toFixed(2)})` : "";
    ctx.filter = (f0 === "none" && !br) ? "none" : ((f0 === "none" ? "" : f0) + br).trim();
  }
  if(spec.img){
    const sw = spec.img.videoWidth || spec.img.naturalWidth || spec.img.width || iw;
    const sh = spec.img.videoHeight || spec.img.naturalHeight || spec.img.height || ih;
    const crop = photoCoverCropRect(sw, sh, iw, ih, spec.focus || "center");
    ctx.drawImage?.(spec.img, crop.sx, crop.sy, crop.sw, crop.sh, ix, iy, iw, ih);
  } else if(spec.fallbackCanvas){
    ctx.drawImage?.(spec.fallbackCanvas, ix, iy, iw, ih);
  }
  ctx.restore?.();
  if(fx === "crt" || fx === "vhs"){
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    for(let sy = iy; sy < iy + ih; sy += 6) ctx.fillRect?.(ix, sy, iw, 2);
  }
  if(hasCap && !isClean){
    const txt = spec.date ? (spec.caption ? spec.caption + " · " + spec.date : spec.date) : spec.caption;
    ctx.fillStyle = isVintage ? "#4b3822" : "#1e293b";
    ctx.font = `600 ${Math.max(12, Math.round(h * 0.044))}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const lines = photoWrapCanvasText(ctx, txt, iw, 2);
    const lineH = Math.max(14, Math.round(h * 0.05));
    const startY = iy + ih + Math.max(pad, foot) / 2 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((ln, li) => ctx.fillText?.(ln, 0, startY + li * lineH));
  }
  if(isTape){
    ctx.save?.();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = accentHex;
    ctx.fillRect?.(x0 + 14, y0 - 8, 52, 16);
    ctx.fillRect?.(-x0 - 66, y0 - 8, 52, 16);
    ctx.restore?.();
  } else if(layout === "pinboard"){
    photoDrawSticker(ctx, "pin", 0, y0 + 10, 14, -8);
  }
  ctx.restore?.();
}
async function photoCollectJCardTracks(){
  const raw = [];
  const seen = new Set();
  const pushTrack = (t, fallbackNum, durTextHint = "") => {
    if(!t) return;
    const uri = typeof t.uri === "string" ? t.uri.trim() : "";
    const name = String(t.name || t.title || t.label || "").trim();
    if(!name && !uri) return;
    const key = uri || name.toLowerCase();
    if(seen.has(key)) return;
    seen.add(key);
    const numDur = Number(t.duration_ms || t.dur || (typeof S === "object" && t === S.track ? S.dur : 0) || 0);
    const durText = typeof durTextHint === "string" && /^\d{1,3}:\d{2}$/.test(durTextHint.trim()) ? durTextHint.trim()
      : (numDur >= 1000 ? fmt(numDur) : "");
    raw.push({
      uri,
      title: name || ("Track " + (fallbackNum || raw.length + 1)),
      artist: String(t.artists || t.artist || "").trim(),
      dur: numDur,
      durText
    });
  };
  if(typeof S === "object" && S?.track) pushTrack(S.track, 1);
  if(typeof rows !== "undefined" && Array.isArray(rows)){
    for(const r of rows){
      if(raw.length >= 12) break;
      if(r?.kind === "track" || r?.kind === "local" || r?.kind === "loc_queue"){
        const srcT = r.trackObj || r;
        pushTrack({ uri:srcT.uri || r.uri, name:srcT.name || r.label, artists:srcT.artists || "", dur:srcT.dur || srcT.duration_ms || 0 }, raw.length + 1, r.right || "");
      }
    }
  }
  if(raw.length < 12 && typeof songKitListIndex === "function"){
    try{
      const kits = await songKitListIndex();
      for(const k of kits){
        if(raw.length >= 12) break;
        pushTrack(k, raw.length + 1);
      }
    }catch{}
  }
  const out = [];
  for(const tr of raw.slice(0, 12)){
    const badges = [];
    let note = "";
    if(tr.uri){
      try{ if(await kvDb("get", "sim:" + tr.uri)) badges.push("SM"); }catch{}
      try{ if(await kvDb("get", "sing:" + tr.uri)) badges.push("SING"); }catch{}
      try{
        const kit = await kvDb("get", "songkit:" + tr.uri);
        if(kit){
          if(kit.bookId) badges.push("MEM");
          if(!note && kit.note) note = String(kit.note);
        }
      }catch{}
    }
    out.push({ ...tr, badges, note });
  }
  if(!out.length && Array.isArray(ph.meta)){
    ph.meta.slice(0, 8).forEach((m, idx) => {
      const ms = m?.dur ? Math.round(m.dur * 1000) : 0;
      out.push({
        uri: "",
        title: m?.caption || m?.name || ("Memory #" + (idx + 1)),
        artist: m?.date || "Scrapbook Snapshot",
        dur: ms,
        durText: ms >= 1000 ? fmt(ms) : "",
        badges: ["MEM"],
        note: ""
      });
    });
  }
  return out;
}
async function photoExportJCardCanvas(opts = {}){
  const [W, H] = PHOTO_POSTER_DIMS.jcard;
  const cv = opts.canvas || (typeof document !== "undefined" ? document.createElement("canvas") : null);
  if(!cv) throw new Error("Canvas unavailable");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext?.("2d");
  if(!ctx) throw new Error("2D context unavailable");
  const surf = photoSanitizeSurface(ph.surface);
  const frame = photoSanitizeFrame(ph.frame);
  const fx = photoSanitizeFx(ph.fx);
  const accent = photoSanitizeAccent(ph.accent);
  const accentHex = PHOTO_ACCENT_HEX[accent] || "#ef4444";
  const layout = photoSanitizeLayout(ph.layout);

  ctx.fillStyle = "#0b0f1c";
  ctx.fillRect?.(0, 0, W, H);
  const M = 28, backX = M, backW = 584, spineX = backX + backW, spineW = 164, frontX = spineX + spineW, frontW = W - M - frontX;
  const panelH = H - M * 2;

  ctx.save?.();
  ctx.beginPath?.(); ctx.rect?.(frontX, M, frontW, panelH); ctx.clip?.();
  ctx.save?.();
  ctx.translate?.(frontX, M);
  photoDrawSurfaceCanvas(ctx, frontW, panelH, surf, accentHex);
  ctx.restore?.();
  const hasReal = Array.isArray(ph.urls) && ph.urls.length > 0;
  const frontSlots = hasReal
    ? photoChooseSlots(ph.urls.length, Math.max(0, ph.i), ph.meta, Math.min(2, ph.urls.length))
    : [0, 1];
  const imgs = hasReal
    ? await Promise.all(frontSlots.map(idx => photoLoadCanvasMedia(ph.urls[idx], ph.meta[idx])))
    : [null, null];
  const heroSpots = imgs.length > 1
    ? [{ cx: frontX + frontW * 0.36, cy: M + panelH * 0.42, w: 345, h: 385, rot: -6 }, { cx: frontX + frontW * 0.67, cy: M + panelH * 0.61, w: 320, h: 355, rot: 5 }]
    : [{ cx: frontX + frontW * 0.5, cy: M + panelH * 0.49, w: 460, h: 500, rot: -2 }];
  for(let k = 0; k < imgs.length && k < heroSpots.length; k++){
    const idx = frontSlots[k];
    const m = hasReal ? (ph.meta[idx] || {}) : (PHOTO_DEMO_SPECS[idx % PHOTO_DEMO_SPECS.length] || {});
    const fb = !imgs[k] ? photoDrawDemoCanvas(PHOTO_DEMO_SPECS[(hasReal ? k : idx) % PHOTO_DEMO_SPECS.length]) : null;
    photoDrawCardCanvas(ctx, {
      ...heroSpots[k],
      focus: photoSanitizeFocus(m.focus),
      caption: hasReal ? (m.caption || m.name || "") : (m.title || ""),
      date: hasReal ? (m.date || "") : "Mixtape Cover",
      img: imgs[k],
      fallbackCanvas: fb
    }, { frame, accentHex, fx, layout: layout === "single" ? "polaroid" : layout, bright: ph.bright });
  }
  if(Array.isArray(ph.stickers) && ph.stickers.length){
    for(const st of ph.stickers.slice(0, 6)){
      const r = Math.round(32 * clampNum(st.scale, 0.7, 1.5, 1));
      photoDrawSticker(ctx, st.kind, frontX + (st.x / 100) * frontW, M + (st.y / 100) * panelH, r, st.rot || 0);
    }
  } else {
    photoDrawSticker(ctx, "cassette", frontX + frontW - 64, M + panelH - 58, 30, -8);
  }
  const activeBook = ph.books?.find?.(b => b.id === ph.bookId);
  const deckTitle = (ph.title || activeBook?.name || S.track?.name || "DAYAMP MIXTAPE").slice(0, 42);
  ctx.fillStyle = "rgba(8,12,24,0.82)";
  ctx.fillRect?.(frontX + 28, M + 24, frontW - 56, 74);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect?.(frontX + 28, M + 24, frontW - 56, 74);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 32px sans-serif";
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText?.(deckTitle, frontX + 48, M + 61, frontW - 96);
  const surfLabel = surf === "milkdrop" ? `LIVE MILKDROP · ${photoMilkPresetLabel()}` : (PHOTO_SURFACES[surf]?.label || "Classic Dark").toUpperCase();
  ctx.fillStyle = "rgba(8,12,24,0.84)";
  ctx.fillRect?.(frontX + 28, M + panelH - 64, Math.min(frontW - 140, 470), 38);
  ctx.fillStyle = accentHex;
  ctx.font = "700 15px monospace";
  ctx.fillText?.(surfLabel, frontX + 42, M + panelH - 45, Math.min(frontW - 168, 442));
  ctx.restore?.();

  ctx.save?.();
  ctx.fillStyle = "#161b2e";
  ctx.fillRect?.(spineX, M, spineW, panelH);
  ctx.fillStyle = accentHex;
  ctx.fillRect?.(spineX + 12, M + 18, spineW - 24, 10);
  ctx.fillRect?.(spineX + 12, M + panelH - 28, spineW - 24, 10);
  ctx.save?.();
  ctx.translate?.(spineX + spineW / 2, M + panelH / 2);
  ctx.rotate?.(-Math.PI / 2);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 34px monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText?.(deckTitle.toUpperCase(), 0, -14, panelH - 170);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 18px monospace";
  ctx.fillText?.("SIDE A · DAYAMP TYPE II HIGH BIAS", 0, 22, panelH - 170);
  ctx.restore?.();
  ctx.restore?.();

  const tracks = await photoCollectJCardTracks();
  ctx.save?.();
  ctx.fillStyle = "#f6ebd4";
  ctx.fillRect?.(backX, M, backW, panelH);
  ctx.fillStyle = "#1f2437";
  ctx.fillRect?.(backX, M, backW, 92);
  ctx.fillStyle = accentHex;
  ctx.fillRect?.(backX, M + 86, backW, 6);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 24px monospace";
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText?.("SIDE A · TRACKLIST & SONG KIT", backX + 24, M + 36);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 15px sans-serif";
  ctx.fillText?.(activeBook?.name ? ("Scrapbook: " + activeBook.name) : "DayAmp J-Card Insert · Cut & Fold", backX + 24, M + 66);

  let ty = M + 114;
  const maxRows = Math.min(tracks.length, 12);
  for(let idx = 0; idx < maxRows; idx++){
    const tr = tracks[idx];
    ctx.strokeStyle = "rgba(30,41,59,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath?.(); ctx.moveTo?.(backX + 24, ty + 36); ctx.lineTo?.(backX + backW - 24, ty + 36); ctx.stroke?.();
    ctx.fillStyle = "#64748b";
    ctx.font = "700 15px monospace";
    ctx.fillText?.(String(idx + 1).padStart(2, "0"), backX + 24, ty + 14);
    let bx = backX + backW - 26;
    if(tr.durText){
      ctx.fillStyle = "#475569";
      ctx.font = "600 14px monospace";
      ctx.textAlign = "right";
      ctx.fillText?.(tr.durText, bx, ty + 14);
      ctx.textAlign = "left";
      bx -= 54;
    }
    for(const b of [...tr.badges].reverse()){
      ctx.font = "700 12px monospace";
      const bw = 40;
      bx -= bw;
      ctx.fillStyle = b === "SM" ? "#1d4ed8" : b === "SING" ? "#7e22ce" : "#047857";
      ctx.fillRect?.(bx, ty + 3, bw, 20);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText?.(b, bx + bw / 2, ty + 13);
      ctx.textAlign = "left";
      bx -= 5;
    }
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 17px sans-serif";
    const lineLabel = tr.artist ? `${tr.title} — ${tr.artist}` : tr.title;
    const titleMaxW = Math.max(120, bx - (backX + 60) - 8);
    ctx.fillText?.(lineLabel, backX + 58, ty + 14, titleMaxW);
    ty += 46;
  }

  let linerNote = tracks.find(t => t.note)?.note || ph.notes?.[0]?.text || "";
  if(!linerNote) linerNote = "Link StepMania charts, UltraStar vocals, and Scrapbook memories in DayAmp Song Kit.";
  const noteY = M + panelH - 188;
  ctx.fillStyle = "rgba(15,23,42,0.06)";
  ctx.fillRect?.(backX + 22, noteY, backW - 44, 130);
  ctx.strokeStyle = "rgba(30,41,59,0.22)";
  ctx.strokeRect?.(backX + 22, noteY, backW - 44, 130);
  ctx.fillStyle = "#475569";
  ctx.font = "700 14px monospace";
  ctx.fillText?.("LINER NOTES", backX + 36, noteY + 24);
  ctx.fillStyle = "#1e293b";
  ctx.font = "500 17px sans-serif";
  const noteLines = photoWrapCanvasText(ctx, linerNote, backW - 76, 4);
  noteLines.forEach((ln, li) => ctx.fillText?.(ln, backX + 36, noteY + 52 + li * 22));
  ctx.fillStyle = "#64748b";
  ctx.font = "600 13px monospace";
  ctx.textAlign = "right";
  ctx.fillText?.("DAYAMP J-CARD · 1600×1040", backX + backW - 26, M + panelH - 22);
  ctx.restore?.();

  ctx.save?.();
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 2;
  ctx.setLineDash?.([8, 6]);
  for(const fxLine of [spineX, frontX]){
    ctx.beginPath?.(); ctx.moveTo?.(fxLine, 8); ctx.lineTo?.(fxLine, H - 8); ctx.stroke?.();
  }
  ctx.setLineDash?.([]);
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.strokeRect?.(M, M, W - M * 2, panelH);
  ctx.restore?.();
  return { canvas: cv, width: W, height: H, format: "jcard", count: imgs.length, tracks: tracks.length };
}
async function photoExportPosterCanvas(opts = {}){
  if(opts.format === "jcard") return photoExportJCardCanvas(opts);
  const fmt = (opts.format === "story" || (opts.format === undefined && ph.exportFmt === "story")) ? "story" : "landscape";
  const [W, H] = PHOTO_POSTER_DIMS[fmt];
  const isStory = fmt === "story";
  const cv = opts.canvas || (typeof document !== "undefined" ? document.createElement("canvas") : null);
  if(!cv) throw new Error("Canvas unavailable");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext?.("2d");
  if(!ctx) throw new Error("2D context unavailable");
  const layout = photoSanitizeLayout(ph.layout);
  const surf = photoSanitizeSurface(ph.surface);
  const frame = photoSanitizeFrame(ph.frame);
  const fx = photoSanitizeFx(ph.fx);
  const accent = photoSanitizeAccent(ph.accent);
  const accentHex = PHOTO_ACCENT_HEX[accent] || "#ef4444";
  photoDrawSurfaceCanvas(ctx, W, H, surf, accentHex);

  const maxSlots = PHOTO_LAYOUTS[layout]?.slots || 4;
  const hasReal = Array.isArray(ph.urls) && ph.urls.length > 0;
  let cards = [];
  if(hasReal){
    const chosen = photoChooseSlots(ph.urls.length, Math.max(0, ph.i), ph.meta, Math.min(maxSlots, ph.urls.length));
    const baseSpots = photoPosterCardSpots(layout, chosen.length, W, H, isStory);
    const loadedImgs = await Promise.all(chosen.map(idx => photoLoadCanvasMedia(ph.urls[idx], ph.meta[idx])));
    cards = chosen.map((idx, slot) => {
      const m = ph.meta[idx] || {};
      const sp = baseSpots[slot];
      const useCustom = (layout === "polaroid" || layout === "pinboard") && (m.x != null || m.y != null || m.rot != null || m.scale != null);
      const scale = m.scale != null ? clampNum(m.scale, 0.55, 1.85, 1) : 1;
      const fb = !loadedImgs[slot] ? photoDrawDemoCanvas(PHOTO_DEMO_SPECS[slot % PHOTO_DEMO_SPECS.length]) : null;
      const cap = ph.labels === "off" ? "" : (m.caption || (ph.labels === "captions" ? "" : (ph.labels === "all" || !photoLooksLikeFilename(m.name) ? (m.name || "") : "")));
      return {
        cx: useCustom && m.x != null ? (m.x / 100) * W : sp.cx,
        cy: useCustom && m.y != null ? (m.y / 100) * H : sp.cy,
        w: Math.round(sp.w * scale),
        h: Math.round(sp.h * scale),
        rot: useCustom && m.rot != null ? m.rot : sp.rot,
        z: m.z != null ? m.z : sp.z,
        focus: photoSanitizeFocus(m.focus),
        caption: cap,
        date: m.date || "",
        img: loadedImgs[slot],
        fallbackCanvas: fb
      };
    });
  } else {
    const demoCnt = Math.min(maxSlots, PHOTO_DEMO_SPECS.length);
    const baseSpots = photoPosterCardSpots(layout, demoCnt, W, H, isStory);
    cards = Array.from({ length: demoCnt }, (_, slot) => {
      const spec = PHOTO_DEMO_SPECS[slot];
      const fb = photoDrawDemoCanvas(spec);
      const sp = baseSpots[slot];
      return { ...sp, focus:"center", caption:spec.title, date:"Sample", img:null, fallbackCanvas:fb };
    });
  }
  cards.sort((a, b) => (a.z || 0) - (b.z || 0));
  if(layout === "filmstrip"){
    ctx.fillStyle = "rgba(8,10,16,0.9)";
    if(isStory) ctx.fillRect?.(W * 0.08, H * 0.04, W * 0.84, H * 0.92);
    else ctx.fillRect?.(W * 0.03, H * 0.14, W * 0.94, H * 0.72);
  }
  for(const card of cards){
    photoDrawCardCanvas(ctx, card, { frame, accentHex, fx, layout, bright: ph.bright });
  }
  if((layout === "polaroid" || layout === "pinboard") && Array.isArray(ph.notes)){
    for(const nt of ph.notes){
      const [bgFill, txFill] = PHOTO_NOTE_FILLS[nt.color] || PHOTO_NOTE_FILLS.butter;
      const nw = Math.round(Math.min(W, H) * 0.21), nh = Math.round(nw * 0.72);
      ctx.save?.();
      ctx.translate?.((nt.x / 100) * W, (nt.y / 100) * H);
      ctx.rotate?.(((nt.rot || 0) * Math.PI) / 180);
      ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      ctx.fillStyle = bgFill;
      ctx.fillRect?.(-nw / 2, -nh / 2, nw, nh);
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillRect?.(-22, -nh / 2 - 5, 44, 10);
      ctx.fillStyle = txFill;
      ctx.font = `600 ${Math.max(13, Math.round(nw * 0.085))}px sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const lines = photoWrapCanvasText(ctx, nt.text, nw - 20, 4);
      const lh = Math.max(15, Math.round(nw * 0.1));
      const sy = -((lines.length - 1) * lh) / 2 + 4;
      lines.forEach((ln, li) => ctx.fillText?.(ln, 0, sy + li * lh));
      ctx.restore?.();
    }
  }
  if(Array.isArray(ph.stickers)){
    for(const st of ph.stickers){
      const r = Math.round(Math.min(W, H) * 0.036 * clampNum(st.scale, 0.7, 1.5, 1));
      photoDrawSticker(ctx, st.kind, (st.x / 100) * W, (st.y / 100) * H, r, st.rot || 0);
    }
  }
  if(ph.title && ph.titlePos !== "off"){
    ctx.save?.();
    ctx.font = `700 ${Math.round(Math.min(W, H) * 0.036)}px sans-serif`;
    const tw = Math.min(W * 0.78, (ctx.measureText?.(ph.title)?.width ?? ph.title.length * 14) + 56);
    const th = Math.round(Math.min(W, H) * 0.068);
    const tx = ph.titlePos === "tc" ? (W - tw) / 2 : Math.round(W * 0.04);
    const ty = ph.titlePos === "bl" ? (H - th - Math.round(H * 0.04)) : Math.round(H * 0.036);
    ctx.fillStyle = "rgba(10,14,26,0.78)";
    ctx.fillRect?.(tx, ty, tw, th);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.strokeRect?.(tx, ty, tw, th);
    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText?.(ph.title, tx + tw / 2, ty + th / 2);
    ctx.restore?.();
  }
  ctx.save?.();
  ctx.font = "600 14px monospace";
  ctx.fillStyle = "rgba(255,255,255,0.68)";
  ctx.textAlign = "right"; ctx.textBaseline = "bottom";
  ctx.fillText?.("DAYAMP SCRAPBOOK", W - 22, H - 16);
  ctx.restore?.();
  return { canvas: cv, width: W, height: H, format: fmt, count: cards.length };
}
async function photoDownloadPoster(opts = {}){
  const res = await photoExportPosterCanvas(opts);
  const slug = (ph.title || "dayamp-scrapbook").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "dayamp-scrapbook";
  const filename = `${slug}-${res.format}-${res.width}x${res.height}.png`;
  const triggerDl = url => {
    if(typeof document === "undefined" || !url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body?.appendChild?.(a);
    a.click?.();
    a.remove?.();
  };
  if(typeof res.canvas.toBlob === "function"){
    await new Promise(resolve => {
      res.canvas.toBlob(blob => {
        if(blob && typeof URL?.createObjectURL === "function"){
          const url = URL.createObjectURL(blob);
          triggerDl(url);
          setTimeout(() => { try{ URL.revokeObjectURL(url); }catch{} }, 2000);
        } else if(typeof res.canvas.toDataURL === "function"){
          triggerDl(res.canvas.toDataURL("image/png"));
        }
        resolve();
      }, "image/png");
    });
  } else if(typeof res.canvas.toDataURL === "function"){
    triggerDl(res.canvas.toDataURL("image/png"));
  }
  if(typeof flash === "function") flash(`Saved PNG Poster (${res.width}×${res.height})`);
  return { ...res, filename, ok:true };
}
function photoArrangeSet(on){
  const want = !!on;
  if(want){
    if(!ph.urls.length){
      if(typeof flash === "function") flash("Add photos or Load Demo Scrapbook first");
      return false;
    }
    if(typeof idle === "boolean" && idle && typeof idleSet === "function") idleSet(false);
    if(typeof resetBonusCleanup === "function") resetBonusCleanup(null);
    if($("#setupBody")) $("#setupBody").innerHTML = "";
    $("#setup")?.classList?.remove?.("show");
    if(typeof menuClose === "function") menuClose();
    if(!ph.on && typeof bgUse === "function") bgUse("photo").catch(() => {});
    if(typeof wall === "boolean" && !wall && typeof setWall === "function") setWall(true);
    if(ph.layout !== "polaroid" && ph.layout !== "pinboard"){
      ph.layout = "polaroid";
      LS.set("ra_phlayout", "polaroid");
      if(typeof flash === "function") flash("Switched to Polaroid Collage — drag photos anywhere!");
    }
    ph.arrange = true;
    ph.selectedIdx = Math.max(0, ph.i);
    document.body?.classList?.add?.("ph-arrange");
    if(typeof document !== "undefined"){
      let bar = $("#ph_arr_bar");
      if(!bar){
        bar = document.createElement("div");
        bar.id = "ph_arr_bar";
        bar.innerHTML = `<span class="ph_arr_hint">Drag prints · Tap card to edit · Wheel or pinch size</span><button type="button" id="ph_arr_note">+ Sticky Note</button><button type="button" id="ph_arr_stk">+ Sticker</button><button type="button" id="ph_arr_reset">Reset Layout</button><button type="button" id="ph_arr_studio">Studio…</button><button type="button" id="ph_arr_done" class="on">Done [Esc]</button>`;
        bar.querySelector("#ph_arr_note").onclick = e => {
          e?.stopPropagation?.();
          photoOpenInlinePrompt({
            title:"Add Sticky Note",
            value:"",
            placeholder:"Write a cute note or memory…",
            maxLen:120,
            colors:PHOTO_NOTE_COLORS,
            color:PHOTO_NOTE_COLORS[ph.notes.length % PHOTO_NOTE_COLORS.length],
            onSave:(val, col) => { if(val && val.trim()) photoNoteAdd(val, col); }
          });
        };
        bar.querySelector("#ph_arr_stk").onclick = e => {
          e?.stopPropagation?.();
          if(typeof showMenu === "function") showMenu(e, [
            { hd:"ADD RETRO STICKER" },
            ...Object.values(PHOTO_STICKERS).map(k => ({ label:k.label, fn:() => photoStickerAdd(k.id) }))
          ], null, { ignoreShutBy:true });
          else photoStickerAdd("pin");
        };
        bar.querySelector("#ph_arr_reset").onclick = e => { e?.stopPropagation?.(); photoResetPlacements(); };
        bar.querySelector("#ph_arr_studio").onclick = e => { e?.stopPropagation?.(); photoArrangeSet(false); photoStudioOpen(); };
        bar.querySelector("#ph_arr_done").onclick = e => { e?.stopPropagation?.(); photoArrangeSet(false); };
      }
      const host = document.fullscreenElement || document.body;
      if(host && bar.parentElement !== host) host.append(bar);
      bar.hidden = false;
    }
    photoSyncDomAttrs();
    photoRenderStageInto($("#phstage"), ph.layout, false);
    photoRenderOverlays();
    return true;
  }
  ph.arrange = false;
  ph.selectedIdx = -1;
  ph.selectedNoteId = "";
  ph.selectedStickerId = "";
  document.body?.classList?.remove?.("ph-arrange");
  $("#ph_inline_pop")?.remove?.();
  const bar = $("#ph_arr_bar");
  if(bar) bar.hidden = true;
  photoSyncDomAttrs();
  if(ph.on && ph.layout !== "single") photoRenderStageInto($("#phstage"), ph.layout, false);
  photoRenderOverlays();
  if(typeof vizSyncBar === "function") vizSyncBar();
  if(ph.meta.length || ph.notes.length || ph.stickers.length) photoPersistActiveMetaAndSettings().catch(() => {});
  return false;
}
if(typeof addEventListener === "function") addEventListener("keydown", e => {
  if(ph.arrange && e.key === "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target) && !(typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE.active) && $("#menu")?.style?.display !== "block" && !$("#setup")?.classList?.contains?.("show") && !(typeof tips === "object" && tips?.on)){
    e.preventDefault();
    e.stopImmediatePropagation?.();
    photoArrangeSet(false);
  }
}, true);
async function photoForgetAll(){
  if(ph.arrange) photoArrangeSet(false);
  ph.seq = (ph.seq || 0) + 1;
  await bgUse("milk");
  await photoBookLocked(async () => {
    await kvDb("del", photoBookKey(ph.bookId));
    if(ph.bookId !== PHOTO_DEFAULT_BOOK_ID){
      const bIdx = photoSanitizeBookIndex(await kvDb("get", PHOTO_BOOKS_INDEX_KEY));
      const nextIdx = bIdx.map(b => b.id === ph.bookId ? { ...b, count:0, bytes:0, updatedAt:Date.now() } : b);
      if(await kvDb("put", PHOTO_BOOKS_INDEX_KEY, nextIdx) === false && typeof flash === "function") flash("Failed saving scrapbook index", true);
      ph.books = nextIdx;
    }
  });
  photoRevokeUrlList(ph.urls);
  ph.urls = [];
  ph.meta = [];
  ph.notes = [];
  ph.stickers = [];
  ph.lastRejected = [];
  ph.selectedNoteId = "";
  ph.selectedStickerId = "";
  ph.n = 0;
  ph.i = -1;
  ph.loaded = true;
  LS.set("ra_phn", 0);
  photoClearStageEl($("#phstage"));
  for(const id of ["#ph0", "#ph1", "#phv0", "#phv1"]){
    const el = $(id);
    if(el){
      try{ el.pause?.(); }catch{}
      el.onload = null; el.onloadeddata = null; el.onerror = null;
      el.classList?.remove?.("on", "kb-a", "kb-b");
      el.removeAttribute?.("src");
      try{ el.load?.(); }catch{}
    }
  }
  photoRenderOverlays();
  ph.studioRefresh?.();
  flash("Photos forgotten");
}
const PHOTO_DEMO_SPECS = [
  { name:"neon_horizon_97.png", title:"Neon Horizon '97", c0:"#14062b", c1:"#ff4fd8", acc:"#5ef2ff", kind:"sunset" },
  { name:"cassette_sunset.png", title:"Cassette XLII", c0:"#241008", c1:"#ff9233", acc:"#ffe066", kind:"cassette" },
  { name:"arcade_midnight.gif", title:"Arcade Grid", c0:"#051226", c1:"#24f06b", acc:"#38f5ff", kind:"arcade", animGif:true },
  { name:"vinyl_lounge.png", title:"Vinyl Lounge", c0:"#1a0b1f", c1:"#ffd166", acc:"#ff7af5", kind:"vinyl" }
];
function photoBuildGifPalette(){
  const pal = new Uint8Array(256 * 3);
  let p = 0;
  const levels = [0, 51, 102, 153, 204, 255];
  for(let r = 0; r < 6; r++){
    for(let g = 0; g < 6; g++){
      for(let b = 0; b < 6; b++){
        pal[p++] = levels[r]; pal[p++] = levels[g]; pal[p++] = levels[b];
      }
    }
  }
  for(let k = 0; k < 40; k++){
    const v = Math.min(255, Math.round((k / 39) * 255));
    pal[p++] = v; pal[p++] = v; pal[p++] = v;
  }
  return pal;
}
function photoRgbaToIdx256(rgba, width, height){
  const n = width * height;
  const out = new Uint8Array(n);
  const q = v => Math.max(0, Math.min(5, Math.round((v || 0) / 51)));
  for(let i = 0; i < n; i++){
    const o = i * 4;
    const r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
    if(Math.abs(r - g) < 10 && Math.abs(g - b) < 10){
      out[i] = 216 + Math.min(39, Math.round((r / 255) * 39));
    } else {
      out[i] = q(r) * 36 + q(g) * 6 + q(b);
    }
  }
  return out;
}
function photoLzwGifBlocks(indices){
  const minCodeSize = 8, clearCode = 256, eoiCode = 257;
  const bytes = [];
  let bitBuf = 0, bitCnt = 0;
  const emit = (code, bits) => {
    bitBuf |= (code << bitCnt);
    bitCnt += bits;
    while(bitCnt >= 8){
      bytes.push(bitBuf & 0xff);
      bitBuf >>>= 8;
      bitCnt -= 8;
    }
  };
  let codeSize = minCodeSize + 1, nextCode = eoiCode + 1;
  let dict = new Map();
  const reset = () => {
    dict = new Map();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };
  emit(clearCode, codeSize);
  let prefix = indices.length ? indices[0] : 0;
  for(let i = 1; i < indices.length; i++){
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = dict.get(key);
    if(hit !== undefined){
      prefix = hit;
    } else {
      emit(prefix, codeSize);
      if(nextCode < 4096){
        dict.set(key, nextCode++);
        if(nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clearCode, codeSize);
        reset();
      }
      prefix = k;
    }
  }
  if(indices.length) emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if(bitCnt > 0) bytes.push(bitBuf & 0xff);

  const sub = [];
  for(let off = 0; off < bytes.length; off += 255){
    const len = Math.min(255, bytes.length - off);
    sub.push(len);
    for(let j = 0; j < len; j++) sub.push(bytes[off + j]);
  }
  sub.push(0);
  return sub;
}
function photoEncodeGif89a(framesRgba, width, height, delayCs = 12){
  const w = Math.max(1, Math.min(4096, Math.trunc(width)));
  const h = Math.max(1, Math.min(4096, Math.trunc(height)));
  const dly = Math.max(2, Math.min(6000, Math.trunc(delayCs)));
  const pal = photoBuildGifPalette();
  const chunks = [];
  const push = arr => chunks.push(arr instanceof Uint8Array ? arr : new Uint8Array(arr));
  push([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    w & 0xff, (w >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff,
    0xf7, 0x00, 0x00
  ]);
  push(pal);
  push([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00
  ]);
  for(const rgba of framesRgba){
    push([0x21, 0xf9, 0x04, 0x04, dly & 0xff, (dly >> 8) & 0xff, 0x00, 0x00]);
    push([0x2c, 0x00, 0x00, 0x00, 0x00, w & 0xff, (w >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff, 0x00]);
    push([0x08]);
    push(photoLzwGifBlocks(photoRgbaToIdx256(rgba, w, h)));
  }
  push([0x3b]);
  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for(const c of chunks){ out.set(c, pos); pos += c.length; }
  return out;
}
function photoMakeDemoAnimGif(sp){
  if(typeof document === "undefined" || typeof document.createElement !== "function") return null;
  const W = 240, H = 160;
  const cv = document.createElement("canvas");
  if(!cv) return null;
  cv.width = W; cv.height = H;
  const g = typeof cv.getContext === "function" ? cv.getContext("2d") : null;
  if(!g || typeof g.getImageData !== "function" || typeof g.createLinearGradient !== "function") return null;
  const frames = [];
  for(let f = 0; f < 6; f++){
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, sp.c0 || "#051226");
    grad.addColorStop(0.58, sp.c1 || "#24f06b");
    grad.addColorStop(1, "#070914");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    for(let i = 0; i < 24; i++){
      g.fillStyle = ((i + f) % 2) ? "#5ef2ff" : "#ffffff";
      g.fillRect((i * 47 + f * 7) % W, (i * 29 + 7) % 86, 2, 2);
    }
    for(let i = 0; i < 12; i++){
      const phase = ((f / 6) * Math.PI * 2) + i * 0.55;
      const bh = 22 + Math.round((0.5 + 0.5 * Math.sin(phase)) * 56);
      g.fillStyle = (i % 3 === f % 3) ? "#ffffff" : (sp.acc || "#38f5ff");
      g.fillRect(14 + i * 18, 134 - bh, 12, bh);
    }
    g.fillStyle = "rgba(8,12,24,0.8)";
    g.fillRect(8, 134, 152, 20);
    g.fillStyle = "#ffffff";
    g.font = "bold 12px monospace";
    g.fillText?.((sp.title || "Arcade Grid") + " · GIF", 14, 148);
    const imgData = g.getImageData(0, 0, W, H);
    if(!imgData?.data) return null;
    frames.push(imgData.data);
  }
  const u8 = photoEncodeGif89a(frames, W, H, 14);
  if(typeof Blob === "function") return new Blob([u8], { type:"image/gif" });
  return null;
}
let photoSampleCache = null;
function photoDrawDemoCanvas(sp){
  if(typeof document === "undefined" || typeof document.createElement !== "function") return null;
  const cv = document.createElement("canvas");
  if(!cv) return null;
  cv.width = 480; cv.height = 320;
  const g = typeof cv.getContext === "function" ? cv.getContext("2d") : null;
  if(!g || typeof g.createLinearGradient !== "function" || typeof g.arc !== "function") return null;
  const grad = g.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, sp.c0);
  grad.addColorStop(0.58, sp.c1);
  grad.addColorStop(1, "#070914");
  g.fillStyle = grad;
  g.fillRect(0, 0, 480, 320);
  g.strokeStyle = sp.acc;
  g.lineWidth = 2;
  if(sp.kind === "sunset"){
    g.fillStyle = "#ffd166";
    g.beginPath(); g.arc(240, 148, 68, 0, Math.PI * 2); g.fill();
    g.fillStyle = sp.c0;
    for(let y = 136; y < 220; y += 12) g.fillRect(160, y, 160, 4);
    for(let x = -120; x <= 600; x += 40){ g.beginPath(); g.moveTo(240 + (x - 240) * 0.2, 200); g.lineTo(x, 320); g.stroke(); }
    for(let y = 204; y < 320; y += 18){ g.beginPath(); g.moveTo(0, y); g.lineTo(480, y); g.stroke(); }
  } else if(sp.kind === "cassette"){
    g.fillStyle = "#161210"; g.fillRect(92, 68, 296, 184); g.strokeRect(92, 68, 296, 184);
    g.fillStyle = "#ffe066"; g.fillRect(114, 90, 252, 46);
    g.fillStyle = "#120a06";
    for(const cx of [184, 296]){ g.beginPath(); g.arc(cx, 174, 24, 0, Math.PI * 2); g.fill(); g.stroke(); }
  } else if(sp.kind === "arcade"){
    for(let i = 0; i < 40; i++){ g.fillStyle = i % 2 ? "#5ef2ff" : "#fff"; g.fillRect((i * 73 + 19) % 480, (i * 41 + 11) % 180, 3, 3); }
    for(let i = 0; i < 14; i++){ g.fillStyle = sp.acc; const h = 30 + ((i * 29) % 95); g.fillRect(28 + i * 31, 286 - h, 20, h); }
  } else {
    g.fillStyle = "#0b0e18"; g.beginPath(); g.arc(240, 160, 96, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = sp.c1; g.beginPath(); g.arc(240, 160, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#070914"; g.beginPath(); g.arc(240, 160, 8, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = "rgba(8,12,24,.74)";
  g.fillRect(16, 266, 232, 34);
  g.fillStyle = "#fff";
  g.font = "bold 18px Consolas,monospace";
  if(typeof g.fillText === "function") g.fillText(sp.title, 26, 289);
  return cv;
}
function photoGetSampleFrames(){
  if(Array.isArray(photoSampleCache) && photoSampleCache.length) return photoSampleCache;
  const out = [];
  for(const sp of PHOTO_DEMO_SPECS){
    const cv = photoDrawDemoCanvas(sp);
    if(!cv || typeof cv.toDataURL !== "function") continue;
    try{
      const url = cv.toDataURL("image/png");
      if(url && url.startsWith("data:image/")) out.push({ name:sp.name, title:sp.title, url });
    }catch{}
  }
  if(out.length) photoSampleCache = out;
  return out;
}
async function photoLoadDemoScrapbook(){
  const files = [];
  for(const sp of PHOTO_DEMO_SPECS){
    let blob = null, mime = "image/png";
    if(sp.animGif){
      blob = photoMakeDemoAnimGif(sp);
      if(blob) mime = "image/gif";
    }
    if(!blob){
      const cv = photoDrawDemoCanvas(sp);
      if(!cv || typeof cv.toBlob !== "function") continue;
      blob = await new Promise(r => cv.toBlob(r, "image/png"));
      mime = "image/png";
    }
    if(blob){
      let f = blob;
      try{ f = new File([blob], sp.name, { type:mime }); }catch{ blob.name = sp.name; }
      files.push(f);
    }
  }
  if(!files.length) return { ok:false, added:0 };
  if(ph.layout === "single"){
    ph.layout = "polaroid";
    LS.set("ra_phlayout", "polaroid");
  }
  const res = await photoAdd(files);
  if(res.ok){
    for(let k = 0; k < PHOTO_DEMO_SPECS.length && (ph.meta.length - PHOTO_DEMO_SPECS.length + k) >= 0; k++){
      const idx = ph.meta.length - PHOTO_DEMO_SPECS.length + k;
      if(ph.meta[idx]) ph.meta[idx].caption = PHOTO_DEMO_SPECS[k].title;
    }
    await photoPersistActiveMetaAndSettings().catch(() => {});
    ph.studioRefresh?.();
    photoShow(0);
    if(typeof vizSyncBar === "function") vizSyncBar();
  }
  return res;
}
function photoPick(opts){
  if(typeof document === "undefined" || typeof document.createElement !== "function") return;
  const old = $("#phs_file_in");
  if(old) old.remove?.();
  const inp = Object.assign(document.createElement("input"), {
    id:"phs_file_in",
    type:"file",
    multiple:true,
    accept:PHOTO_ALLOWED_MIMES.join(",")
  });
  inp.hidden = true;
  if(inp.style) Object.assign(inp.style, { position:"fixed", left:"-9999px", top:"-9999px", opacity:"0", pointerEvents:"none" });
  inp.setAttribute?.("aria-hidden", "true");
  inp.tabIndex = -1;
  const cleanup = () => { inp.onchange = null; inp.oncancel = null; inp.remove?.(); };
  inp.onchange = () => {
    const picked = inp.files ? [...inp.files] : [];
    cleanup();
    if(picked.length) photoAdd(picked, opts);
  };
  inp.oncancel = cleanup;
  document.body?.appendChild?.(inp);
  inp.click();
}
function photoShow(step, opts){
  if(!ph.urls.length) return false;
  const n = ph.urls.length;
  const delta = typeof step === "number" && Number.isFinite(step) ? Math.trunc(step) : (step ? 1 : 0);
  if(opts && Number.isFinite(opts.exactIndex)){
    ph.i = ((Math.trunc(opts.exactIndex) % n) + n) % n;
  } else if(opts?.auto && ph.shuffle && n > 1 && delta !== 0){
    let next = ph.i;
    for(let tries = 0; tries < 6 && next === ph.i; tries++) next = Math.floor(Math.random() * n);
    if(next === ph.i) next = (ph.i + 1) % n;
    ph.i = next;
  } else {
    if(ph.i < 0) ph.i = delta < 0 ? n - 1 : 0;
    else ph.i = ((ph.i + delta) % n + n) % n;
  }
  ph.lastDir = delta < 0 ? -1 : 1;
  const seq = ph.seq = (ph.seq || 0) + 1;
  photoSyncDomAttrs();
  const { stage:stageEl } = photoEnsureStageEls();
  const releaseVideoSlot = v => {
    if(!v) return;
    v.onloadeddata = null; v.onerror = null;
    try{ v.pause?.(); }catch{}
    v.classList?.remove?.("on", "kb-a", "kb-b");
    if(v.getAttribute?.("src")){
      try{ v.removeAttribute?.("src"); v.load?.(); }catch{}
    }
  };
  if(ph.layout !== "single"){
    for(const id of ["#ph0", "#ph1"]){
      const im = $(id);
      if(im){ im.onload = null; im.onerror = null; im.classList?.remove?.("on", "kb-a", "kb-b"); }
    }
    releaseVideoSlot($("#phv0"));
    releaseVideoSlot($("#phv1"));
    photoRenderStageInto(stageEl, ph.layout, false);
  } else {
    photoClearStageEl(stageEl);
    const url = ph.urls[ph.i];
    const meta = ph.meta[ph.i] || {};
    const isVid = photoIsVideoMeta(meta, url);
    const nextSlot = ph.flip ^ 1;
    const prevSlot = ph.flip;
    const fromImg = $("#ph" + prevSlot), toImg = $("#ph" + nextSlot);
    const fromVid = $("#phv" + prevSlot), toVid = $("#phv" + nextSlot);
    const allSlots = [fromImg, toImg, fromVid, toVid].filter(Boolean);
    for(const el of allSlots){ el.onload = null; el.onloadeddata = null; el.onerror = null; }
    const kbCls = (ph.kbFlip ^= 1) ? "kb-a" : "kb-b";
    if(isVid && toVid){
      toVid.muted = true; toVid.defaultMuted = true; toVid.loop = true; toVid.playsInline = true; toVid.autoplay = false; toVid.preload = "auto";
      const revealVid = () => {
        if(ph.seq !== seq) return;
        for(const el of allSlots){ if(el !== toVid) el.classList?.remove?.("on"); }
        releaseVideoSlot(fromVid);
        toVid.classList?.remove?.("kb-a", "kb-b");
        if(ph.kenBurns && !ph.motionPaused) toVid.classList?.add?.(kbCls);
        toVid.classList?.add?.("on");
        photoSyncVideos();
      };
      const sameAlready = (toVid.getAttribute?.("src") === url || toVid.src === url) && (toVid.readyState >= 2);
      toVid.onloadeddata = revealVid;
      toVid.onerror = revealVid;
      if(sameAlready) revealVid();
      else {
        toVid.src = url;
        if(toVid.readyState >= 2) revealVid();
      }
      ph.flip ^= 1;
    } else if(toImg){
      const revealImg = () => {
        if(ph.seq !== seq) return;
        for(const el of allSlots){ if(el !== toImg) el.classList?.remove?.("on"); }
        releaseVideoSlot(fromVid);
        releaseVideoSlot(toVid);
        toImg.classList?.remove?.("kb-a", "kb-b");
        if(ph.kenBurns) toImg.classList?.add?.(kbCls);
        toImg.classList.add("on");
      };
      const sameAlready = (toImg.getAttribute?.("src") === url || toImg.src === url) && toImg.complete && toImg.naturalWidth > 0;
      toImg.onload = revealImg;
      toImg.onerror = revealImg;
      if(sameAlready){
        revealImg();
      } else {
        toImg.src = url;
        if(toImg.complete && toImg.naturalWidth > 0) revealImg();
      }
      ph.flip ^= 1;
    }
  }
  ph.at = performance.now();
  photoRenderOverlays();
  if(typeof fsHudSync === "function") fsHudSync();
  if(typeof tvSyncHud === "function" && typeof idle === "boolean" && idle) tvSyncHud();
  ph.studioRefresh?.({ indexOnly:true });
  if(typeof tvWandRender === "function") tvWandRender();
  photoSyncVideos();
  return true;
}
function photoBeatUpdate(now){
  const bRaw = typeof bass === "number" ? bass : 0;
  const b = Number.isFinite(bRaw) ? Math.max(0, Math.min(1.5, bRaw)) : 0;
  const bpm = typeof lockedBpm === "number" && Number.isFinite(lockedBpm) ? lockedBpm : 0;
  const dt = now - (ph.beatLastAt || 0);
  const minGap = calm ? 1500 : 450;
  const bassHit = b >= 0.42 && b > (ph.beatAvg || 0) * 1.25 && dt >= minGap;
  const bpmHit = !!(typeof S === "object" && S?.playing) && bpm >= 55 && bpm <= 240 && dt >= Math.max(minGap, (60000 / bpm) * 0.95);
  ph.beatAvg = (ph.beatAvg || 0) * 0.85 + b * 0.15;
  if(!bassHit && !bpmHit) return false;
  ph.beatCount = (ph.beatCount || 0) + 1;
  ph.beatLastAt = now;
  return true;
}
function photoUpdatePulse(){
  const bg = $("#phbg");
  if(!bg) return 0;
  const bRaw = typeof bass === "number" ? bass : 0;
  const b = Number.isFinite(bRaw) ? Math.max(0, Math.min(1.5, bRaw)) : 0;
  const mult = ph.pulse === "strong" ? 1.25 : 0.72;
  const target = (calm || ph.pulse === "off") ? 0 : Math.max(0, Math.min(1, b * mult));
  ph.pulseVal = ph.pulseVal * 0.72 + target * 0.28;
  if(ph.pulseVal < 0.005) ph.pulseVal = 0;
  const scaleAmt = ph.pulse === "strong" ? 0.08 : 0.035;
  const glowAmt = ph.pulse === "strong" ? 0.55 : 0.28;
  const pStr = ph.pulseVal.toFixed(3);
  if(pStr !== ph.lastPulseCss){
    ph.lastPulseCss = pStr;
    bg.style?.setProperty?.("--ph-pulse", pStr);
    bg.style?.setProperty?.("--ph-scale", (1 + ph.pulseVal * scaleAmt).toFixed(4));
    bg.style?.setProperty?.("--ph-glow", (ph.pulseVal * glowAmt).toFixed(3));
  }
  return ph.pulseVal;
}
function photoTick(now){
  photoUpdatePulse();
  if(ph.arrange) return;
  const tr = S.track?.uri || null;
  if(ph.every === 0){
    if(tr !== ph.track){ ph.track = tr; photoShow(1, { auto:true }); }
  } else if(ph.every === "beat"){
    if(photoBeatUpdate(now)) photoShow(1, { auto:true });
  } else if(typeof ph.every === "number" && ph.every > 0 && now - ph.at >= ph.every * 1000){
    photoShow(1, { auto:true });
  }
}
async function bgUse(kind, name){
  if(mgb.fightOn && kind !== "mugen" && typeof mugenFightExit === "function") mugenFightExit();
  if(kind === "photo"){
    await photoLoad();
    if(!ph.urls.length) return photoPick();
    if(mgb.on) await mugenUse("");
    ph.on = true;
    LS.set("ra_bg", "photo");
    document.body.classList.add("phbg");
    photoSyncDomAttrs();
    const hasSingleSlot = ["#ph0", "#ph1", "#phv0", "#phv1"].some(sel => !!($(sel)?.getAttribute?.("src") || $(sel)?.src));
    const needRender = ph.i < 0 || (ph.layout === "single" ? !hasSingleSlot : !$("#phstage")?.children?.length);
    if(needRender) photoShow(ph.i < 0 ? 1 : 0);
  } else {
    if(ph.arrange) photoArrangeSet(false);
    ph.on = false;
    document.body.classList.remove("phbg", "ph-milk");
    photoSyncDomAttrs();
    await mugenUse(kind === "mugen" ? name : "");
    LS.set("ra_bg", mgb.on ? "mugen" : "milk");
  }
  if((ph.on || mgb.on) && typeof document !== "undefined" && document.fullscreenElement && document.fullscreenElement === $("#vizhole")){
    try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
    setFill(true);
  }
  if((ph.on || mgb.on) && !wall && !stage && !document.body.classList.contains("sngstage") && !document.body.classList.contains("pgstage")) setWall(true);   /* a stage or photos picked from the menu: put them where they can be seen */
  const milkWantedNow = (!ph.on || photoMilkActive()) && !mgb.on;
  if(milkWantedNow){
    if($("#mdc") && $("#mdo") && $("#wall") && $("#mdc").parentElement !== $("#wall")
      && (photoMilkActive() || document.body.classList.contains("sngstage") || document.body.classList.contains("pgstage"))){
      $("#wall").prepend($("#mdc"), $("#mdo"));
    }
    if(wall || fill || stage || document.body.classList.contains("sngstage") || document.body.classList.contains("pgstage")){
      if(!viz && !viz2d) await initViz();
      sizeViz();
    }
  }
  photoSyncVideos();
  mugenUi();
  if(typeof vizSyncBar === "function") vizSyncBar();
  if(typeof fsHudSync === "function") fsHudSync();
  if(typeof singStageBarSync === "function") singStageBarSync();
  if(typeof partyStageSyncBar === "function") partyStageSyncBar();
  if(typeof tvSyncHud === "function") tvSyncHud();
}
function bgRestore(){ const k = LS.get("ra_bg"); if(k === "photo" && !ph.on && ph.n) bgUse("photo"); else if(k !== "photo" && mgb.name && !mgb.on && (mgb.name.startsWith("demo:") || mgb.list.includes(mgb.name))) mugenUse(mgb.name); }
function bgItems(){
  const ev = PH_EVERY.find(e => e[0] === ph.every) || PH_EVERY[4];
  return [
    { label:"Show the backdrop behind the windows (wallpaper)", on:wall, fn:() => $("#v_wall").click() },
    { label:"MilkDrop", on:!mgb.on && !ph.on, fn:() => bgUse("milk") },
    ...MUGEN_DEMO_STAGES.map(d => ({ label:"Demo Stage: " + d.name, on:mgb.on && mgb.demoId === d.id, fn:() => mugenUseDemo(d.id) })),
    ...mgb.list.map(n => ({ label:"Stage: " + n, on:mgb.on && mgb.name === n, fn:() => bgUse("mugen", n) })),
    ...(ph.n ? [{ label:"Photos (" + ph.n + ")", on:ph.on, fn:() => bgUse("photo") }] : []),
    { hr:1 },
    { label:"Play DayFight! Rhythm-Fighter...", on:mgb.fightOn, fn:() => mugenFightEnter({ vs:!!mgb.vsIntro }) },
    { label:"Arcade Character Select & DayBet...", fn:() => mugenArcadeSelectOpen() },
    { label:"M.U.G.E.N. Stage Studio...", fn:mugenStudioOpen },
    { label:"Photos & Scrapbook Studio...", fn:photoStudioOpen },
    ...(ph.on && ph.urls.length ? [{ label:() => ph.arrange ? "Done arranging photos" : "Arrange scrapbook photos...", fn:() => photoArrangeSet(!ph.arrange) }] : []),
    ...(photoMilkActive() ? [
      { label:() => "MilkDrop Preset: " + photoMilkPresetLabel(), stay:true, fn:() => { if(typeof setPreset === "function" && typeof rndPick === "function") setPreset(rndPick()); } }
    ] : []),
    { label:"Import MUGEN .zip stage...", fn:mugenPickZip },
    { label:"Add a MUGEN stage folder...", fn:mugenPick },
    { label:"Add photos or clips...", fn:() => photoPick() },
    ...(ph.n ? [
      { label:"Photos change " + ev[1] + "  (click for next)", stay:true, fn:() => photoSetEvery(PH_EVERY[(PH_EVERY.indexOf(ev) + 1) % PH_EVERY.length][0], true) },
      { label:"Next photo", stay:true, fn:() => photoShow(1) },
      { label:"Forget the photos", fn:photoForgetAll }
    ] : []),
    ...(mgb.on && !mgb.demoId ? [{ label:"Forget the stage \"" + mgb.name + "\"", fn:() => { const n = mgb.name; kvDb("del", "mugen:" + n); mgb.list = mgb.list.filter(x => x !== n); LS.set("ra_mglist", mgb.list); bgUse("milk"); } }] : [])
  ];
}
function photoQrState(){ return phQr; }
const phQr = { room:null, open:false, busy:false, listenersAttached:false };
function photoQrRefreshUi(){
  ph.studioRefresh?.();
  if(typeof tvSyncHud === "function" && typeof idle === "boolean" && idle) tvSyncHud();
  if(typeof tvWandRender === "function") tvWandRender();
}
function photoQrCloseListener(){
  if(phQr.listenersAttached || typeof addEventListener !== "function") return;
  phQr.listenersAttached = true;
  addEventListener("pagehide", e => {
    if(!e?.persisted && phQr.room) photoQrStop(true);
  });
}
async function photoQrStop(quiet){
  const room = phQr.room;
  phQr.room = null;
  if(!room) return;
  room.closed = true;
  try{ room.es?.close?.(); }catch{}
  room.es = null;
  if(typeof fetch === "function"){
    const opts = {
      method:"POST",
      headers:{ "X-DayAmp":"1", "Content-Type":"application/json" },
      body:JSON.stringify({ k:room.key }),
      keepalive:!!quiet
    };
    try{ await (quiet ? fetch("/api/room/" + room.code + "/close", opts) : fetchTimed("/api/room/" + room.code + "/close", opts, 4000)); }catch{}
  }
  if(!quiet) photoQrRefreshUi();
}
async function photoQrStart(){
  if(phQr.room && !phQr.room.closed) return phQr.room;
  if(phQr.busy) return null;
  phQr.busy = true;
  photoQrCloseListener();
  photoQrRefreshUi();
  try{
    let res = { s:0, j:null };
    try{
      const r = await fetchTimed("/api/room", {
        method:"POST",
        headers:{ "X-DayAmp":"1", "Content-Type":"application/json" },
        body:JSON.stringify({ mode:"photo" })
      }, 8000);
      res = { s:r.status, j:await r.json().catch(() => null) };
    }catch{ res = { s:0, j:null }; }
    const j = res.j;
    if(res.s !== 200 || !j || typeof j.code !== "string" || typeof j.key !== "string"){
      const msg = res.s === 429 ? "Two guest rooms are open already. Close one first"
        : res.s === 404 || res.s === 405 || res.s === 501 || res.s === 0 ? "This DayAmp server has no photo drop yet (older serve.py)"
        : "Could not open a Phone QR Drop room";
      if(typeof flash === "function") flash(msg);
      return null;
    }
    const pubUrl = typeof j.url === "string" && /^https:\/\/[A-Za-z0-9.:-]+\/$/.test(j.url) ? j.url : "";
    const orig = typeof location === "object" && location?.origin ? location.origin : "http://127.0.0.1";
    const base = pubUrl || (orig + "/");
    const room = {
      code:j.code, key:j.key, pin:typeof j.pin === "string" ? j.pin : "",
      guestTunnel:!!pubUrl, link:base + "#photo=" + j.code,
      phones:new Map(), photos:[], received:0, lastFrom:"", es:null, closed:false
    };
    phQr.room = room;
    phQr.open = true;
    const parseEvt = e => { try{ return JSON.parse(e.data); }catch{ return null; } };
    if(typeof EventSource === "function"){
      const es = room.es = new EventSource("/api/room/" + room.code + "/events?k=" + encodeURIComponent(room.key));
      es.addEventListener("join", e => {
        if(room.closed || phQr.room !== room) return;
        const d = parseEvt(e);
        if(!d || typeof d.id !== "string") return;
        room.phones.set(d.id, { id:d.id, name:String(d.label || ("Guest " + (d.n || 1))).slice(0, 24) });
        photoQrRefreshUi();
      });
      es.addEventListener("leave", e => {
        if(room.closed || phQr.room !== room) return;
        const d = parseEvt(e);
        if(d && room.phones.delete(d.id)) photoQrRefreshUi();
      });
      es.addEventListener("photo", async e => {
        if(room.closed || phQr.room !== room) return;
        const d = parseEvt(e);
        if(!d || typeof d.id !== "string") return;
        try{
          const resp = await fetchTimed("/api/room/" + room.code + "/photo?k=" + encodeURIComponent(room.key) + "&pid=" + encodeURIComponent(d.id), { cache:"no-store" }, 12000);
          if(!resp.ok || room.closed || phQr.room !== room) return;
          const blob = await resp.blob();
          const fName = typeof d.name === "string" && d.name ? d.name : "photo.jpg";
          const fMime = typeof d.mime === "string" && d.mime ? d.mime : (blob.type || "image/jpeg");
          let file = null;
          if(typeof File === "function") file = new File([blob], fName, { type:fMime });
          else { file = blob; try{ file.name = fName; }catch{} }
          const addRes = await photoAdd([file], { activate:true });
          if(addRes?.ok && ph.n > 0){
            const addedIdx = ph.n - 1;
            const capTxt = typeof d.caption === "string" ? photoSanitizeCaption(d.caption) : "";
            if(capTxt) await photoSetCaption(addedIdx, capTxt);
            if(ph.i !== addedIdx) photoShow(0, { exactIndex:addedIdx });
            room.received++;
            room.lastFrom = typeof d.from === "string" && d.from ? d.from : "Guest";
            room.photos.unshift({ id:d.id, name:fName, from:room.lastFrom, caption:capTxt, at:Date.now() });
            if(room.photos.length > 8) room.photos.length = 8;
            if(typeof flash === "function") flash(`Phone photo added from ${room.lastFrom}!`, true);
            if(typeof backdropFeedback === "function" && ph.on) backdropFeedback(`Dropped by ${room.lastFrom}`, "photo");
          }
        }catch{}
        photoQrRefreshUi();
      });
      es.onerror = () => {
        if(room.closed || phQr.room !== room) return;
        fetch("/api/room/" + room.code + "/clock", { cache:"no-store" }).then(r => {
          if(r.status === 404 && phQr.room === room){
            room.closed = true;
            try{ room.es?.close?.(); }catch{}
            phQr.room = null;
            photoQrRefreshUi();
          }
        }).catch(() => {});
      };
    }
    photoQrRefreshUi();
    return room;
  } finally {
    phQr.busy = false;
    photoQrRefreshUi();
  }
}
function photoQrRenderInto(container, compact){
  if(!container) return false;
  const room = phQr.room;
  const key = [
    compact ? "c" : "f",
    phQr.busy ? "1" : "0",
    room ? room.code : "-",
    room ? room.pin : "-",
    room ? room.phones.size : 0,
    room ? room.received : 0,
    room?.lastFrom || ""
  ].join("|");
  if(container.dataset?.qrKey === key) return true;
  if(container.dataset) container.dataset.qrKey = key;
  container.replaceChildren?.();
  if(!container.children?.length && typeof container.innerHTML === "string") container.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "ph_qr_wrap" + (compact ? " compact" : "");
  if(!room){
    const msg = document.createElement("div");
    msg.className = "ph_qr_hint";
    msg.textContent = phQr.busy ? "Opening temporary memory-only Phone QR Drop room..." : "Start a PIN-protected QR room so friends can drop phone photos directly into this Scrapbook.";
    const goBtn = document.createElement("button");
    goBtn.type = "button";
    goBtn.id = compact ? "tv_wand_qr_start" : "phs_qr_start";
    goBtn.className = "ph_qr_start";
    goBtn.disabled = !!phQr.busy;
    goBtn.textContent = phQr.busy ? "Opening..." : "Start Phone QR Drop";
    goBtn.onclick = ev => { ev?.stopPropagation?.(); photoQrStart(); };
    wrap.append(msg, goBtn);
    container.append(wrap);
    return true;
  }
  const cv = document.createElement("canvas");
  cv.className = "ph_qr_cv";
  const sz = compact ? 104 : 132;
  cv.width = sz; cv.height = sz;
  if(typeof qrDraw === "function") qrDraw(cv, room.link);

  const info = document.createElement("div");
  info.className = "ph_qr_info";
  const pinLine = document.createElement("div");
  pinLine.className = "ph_qr_pin_row";
  pinLine.append(document.createTextNode("PIN "));
  const pinEl = document.createElement("b");
  pinEl.className = "ph_qr_pin";
  pinEl.textContent = room.pin || "----";
  pinLine.append(pinEl);

  const statLine = document.createElement("div");
  statLine.className = "ph_qr_stat";
  statLine.textContent = `${room.phones.size} phone${room.phones.size === 1 ? "" : "s"} · ${room.received} dropped` + (room.lastFrom ? ` (last: ${room.lastFrom})` : "");

  const linkLine = document.createElement("div");
  linkLine.className = "ph_qr_url";
  linkLine.textContent = room.link;
  linkLine.setAttribute?.("data-link", room.link);
  linkLine.title = room.link;

  const acts = document.createElement("div");
  acts.className = "ph_qr_acts";
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "ph_qr_copy";
  copyBtn.textContent = "Copy Link";
  copyBtn.onclick = async ev => {
    ev?.stopPropagation?.();
    let ok = false;
    try{ if(navigator?.clipboard?.writeText){ await navigator.clipboard.writeText(room.link); ok = true; } }catch{}
    copyBtn.textContent = ok ? "Copied!" : "Copy Link";
    if(typeof flash === "function") flash(ok ? "Photo Drop link copied" : "Copy unavailable — select link above", !ok);
    setTimeout(() => { copyBtn.textContent = "Copy Link"; }, 1400);
  };
  const stopBtn = document.createElement("button");
  stopBtn.type = "button";
  stopBtn.className = "ph_qr_stop";
  stopBtn.textContent = "Close Drop";
  stopBtn.onclick = ev => { ev?.stopPropagation?.(); photoQrStop(false); };
  acts.append(copyBtn, stopBtn);

  info.append(pinLine, statLine, linkLine);
  const host = typeof location === "object" && location?.hostname ? location.hostname : "";
  if(!room.guestTunnel && /^(127\.|localhost$|\[)/.test(host)){
    const tip = document.createElement("div");
    tip.className = "ph_qr_warn";
    tip.textContent = "Loopback origin active — open via LAN IP or Tailscale HTTPS on phones.";
    info.append(tip);
  }
  info.append(acts);
  wrap.append(cv, info);
  container.append(wrap);
  return true;
}
function photoStudioOpen(){
  if(ph.arrange) photoArrangeSet(false);
  resetBonusCleanup(null);
  $("#setup .h").textContent = "Photos & Scrapbook Studio";
  $("#setupBody").innerHTML = `<div id="phs_wrap">
    <div class="phs_top">
      <div id="phs_prev"><img id="phs_prev_amb" alt="" aria-hidden="true"><canvas id="phs_prev_milk" width="320" height="180" aria-hidden="true" hidden></canvas><img id="phs_prev_img" alt=""><video id="phs_prev_vid" muted loop playsinline preload="metadata" hidden></video><div id="phs_prev_stage"></div><div id="phs_prev_notes"></div><div id="phs_prev_title" aria-hidden="true"></div><div id="phs_prev_fx"></div><span id="phs_prev_hint" hidden>Drag prints to arrange</span><div id="phs_sample_ov" hidden><div class="phs_sov_txt">Sample Scrapbook Preview — add photos, GIFs, or clips</div><div class="phs_sov_acts"><button type="button" id="phs_sov_add" class="phs_pri">+ Add Media</button><button type="button" id="phs_sov_demo">Load Demo Scrapbook</button><button type="button" id="phs_sov_qr">Phone QR Drop</button></div></div></div>
      <div class="phs_right_col">
        <div class="phs_card" id="phs_info"></div>
        <div id="phs_drop" role="button" tabindex="0">Drop photos, GIFs, or short MP4/WebM/MOV clips here or click <b>Add Media…</b> · Incompatible files? Use <b>Convert Media…</b></div>
      </div>
    </div>
    <div class="phs_card">
      <div class="phs_row"><span class="phs_lbl">Quick Vibes</span><span class="phs_row" id="phs_vibes"></span></div>
    </div>
    <div class="phs_card" id="phs_milk_bar" hidden>
      <div class="phs_row">
        <span class="phs_lbl">Live MilkDrop</span>
        <button type="button" id="phs_milk_prev">Prev Preset</button>
        <button type="button" id="phs_milk_next">Next Preset</button>
        <button type="button" id="phs_milk_rnd">Random Preset</button>
        <span id="phs_milk_preset"></span>
      </div>
    </div>
    <div class="phs_card phs_tb_card">
      <div class="phs_tb_row"><span class="phs_lbl">Media &amp; Export</span>
        <button type="button" id="phs_add" class="phs_pri">Add Media...</button>
        <button type="button" id="phs_demo">Load Demo Scrapbook</button>
        <button type="button" id="phs_qr_btn">Phone QR Drop</button>
        <button type="button" id="phs_prep">Convert Media...</button>
        <button type="button" id="phs_full" class="phs_cta">View Fullscreen</button>
        <button type="button" id="phs_export" class="phs_cta">Export PNG Poster</button>
        <button type="button" id="phs_export_fmt" title="Toggle PNG Poster aspect ratio (16:9 Landscape / 9:16 Mobile Story)">16:9</button>
        <button type="button" id="phs_export_jcard" title="Export 3-panel Cassette J-Card with Tracklist, Song Kit badges & Liner Notes">Export J-Card</button>
        <button type="button" id="phs_songkit" title="Link charts, Online Charts & Scrapbook memories to this track">Song Kit...</button>
      </div>
      <div class="phs_tb_row"><span class="phs_lbl">Playback &amp; Stage</span>
        <button type="button" id="phs_prev_btn">Prev</button>
        <button type="button" id="phs_next_btn">Next</button>
        <button type="button" id="phs_shuf">Shuffle</button>
        <button type="button" id="phs_vid_pause">Pause Motion</button>
        <button type="button" id="phs_arrange">Arrange on Screen</button>
        <button type="button" id="phs_tv">Launch TV Mode</button>
        <button type="button" id="phs_wall">Toggle Wallpaper</button>
        <button type="button" id="phs_milk">Back to MilkDrop</button>
      </div>
    </div>
    <div class="phs_card" id="phs_qr_card" hidden>
      <div class="phs_row" style="justify-content:space-between">
        <span class="phs_lbl" style="font-weight:bold">Phone QR Photo Drop (Scan &amp; upload into active Scrapbook)</span>
        <button type="button" id="phs_qr_hide">Hide</button>
      </div>
      <div id="phs_qr_box"></div>
    </div>
    <div class="phs_card">
      <div class="phs_row"><span class="phs_lbl">Layout</span><span class="phs_row" id="phs_layouts"></span></div>
      <div class="phs_row" style="margin-top:5px"><span class="phs_lbl">Surface</span><span class="phs_row" id="phs_surface"></span></div>
      <div class="phs_row" style="margin-top:5px"><span class="phs_lbl">Frames</span><span class="phs_row" id="phs_frame"></span></div>
      <div class="phs_row" style="margin-top:5px"><span class="phs_lbl">Labels</span><span class="phs_row" id="phs_labels"></span></div>
      <div class="phs_row" style="margin-top:5px"><span class="phs_lbl">Motion</span><span class="phs_row" id="phs_motion"></span><button type="button" id="phs_kb">Ken Burns</button></div>
      <div class="phs_row" style="margin-top:5px"><span class="phs_lbl">Cadence</span><span class="phs_row" id="phs_every"></span></div>
      <div class="phs_row" style="margin-top:5px">
        <span class="phs_lbl">Board Title</span>
        <input id="phs_title_in" placeholder="Optional banner title (e.g. Summer with the Kids)..." maxlength="50" autocomplete="off">
        <span class="phs_row" id="phs_title_pos"></span>
      </div>
    </div>
    <div class="phs_card">
      <div class="phs_row"><span class="phs_lbl">Visual FX</span><span class="phs_row" id="phs_fx"></span></div>
      <div class="phs_row" style="margin-top:5px"><span class="phs_lbl">Transition</span><span class="phs_row" id="phs_trans"></span></div>
      <div class="phs_row" style="margin-top:5px">
        <span class="phs_lbl">Audio Pulse</span><span class="phs_row" id="phs_pulse"></span>
        <span class="phs_lbl" style="margin-left:8px">Brightness</span>
        <input id="phs_bright" type="range" min="30" max="120" step="5" value="${Math.round(ph.bright * 100)}">
        <span id="phs_brightv">${Math.round(ph.bright * 100)}%</span>
      </div>
    </div>
    <div class="phs_card">
      <div class="phs_row" style="justify-content:space-between">
        <span class="phs_lbl" style="font-weight:bold">Active Roll & Captions</span>
        <button type="button" id="phs_clear">Clear Roll</button>
      </div>
      <div class="phs_roll" id="phs_roll"></div>
      <div class="phs_row" style="margin-top:6px">
        <input id="phs_cap_in" placeholder="Caption for active photo (used on Polaroid / Pinboard)..." maxlength="80" autocomplete="off">
        <input id="phs_date_in" placeholder="Date / note (optional)" maxlength="28" autocomplete="off" style="flex:0 1 135px">
        <button type="button" id="phs_cap_save">Save Caption</button>
      </div>
      <div class="phs_row" style="margin-top:7px">
        <button type="button" id="phs_sims_tog">Decorator Controls (Crop, Tilt, Size, Pins, Notes &amp; Stickers) ▾</button>
      </div>
      <div id="phs_sims_body" hidden>
        <div class="phs_row" style="margin-top:6px">
          <span class="phs_lbl">Crop Focus</span>
          <span class="phs_row" id="phs_focus"></span>
          <button type="button" id="phs_pin_btn">Pin on Board</button>
          <button type="button" id="phs_reset_pos">Reset Layout</button>
        </div>
        <div class="phs_row phs_sliders" style="margin-top:5px">
          <span class="phs_lbl">Placement</span>
          <label>X <input id="phs_px" type="range" min="8" max="92" step="1" value="50"></label>
          <label>Y <input id="phs_py" type="range" min="10" max="90" step="1" value="50"></label>
          <label>Tilt <input id="phs_prot" type="range" min="-25" max="25" step="1" value="0"></label>
          <label>Size <input id="phs_pscale" type="range" min="65" max="155" step="5" value="100"></label>
          <button type="button" id="phs_front_btn">Bring Front</button>
        </div>
        <div class="phs_row" style="margin-top:5px">
          <span class="phs_lbl">Pins / Tape</span>
          <span class="phs_row" id="phs_accent"></span>
        </div>
        <div class="phs_row" style="margin-top:6px">
          <span class="phs_lbl">Sticky Note</span>
          <input id="phs_note_in" placeholder="Add a pastel sticky note on Polaroid / Pinboard..." maxlength="120" autocomplete="off">
          <select id="phs_note_col">
            <option value="butter">Butter</option>
            <option value="blush">Blush</option>
            <option value="sage">Sage</option>
            <option value="sky">Sky</option>
            <option value="cream">Cream</option>
          </select>
          <button type="button" id="phs_note_add">Add Note</button>
        </div>
        <div class="phs_notes_list" id="phs_notes_list"></div>
        <div class="phs_row" style="margin-top:6px">
          <span class="phs_lbl">Retro Stickers</span>
          <span class="phs_row" id="phs_stickers_bar"></span>
        </div>
        <div class="phs_stk_list" id="phs_stickers_list"></div>
      </div>
    </div>
    <div class="phs_card">
      <div class="phs_row"><span class="phs_lbl">Scrapbooks</span><span class="phs_row" id="phs_books"></span></div>
      <div class="phs_row" style="margin-top:6px">
        <input id="phs_book_name" placeholder="Scrapbook name (e.g. Summer Roadtrip)" maxlength="40" autocomplete="off">
        <button type="button" id="phs_book_save">Save As</button>
        <button type="button" id="phs_book_ren">Rename</button>
        <button type="button" id="phs_book_del">Delete</button>
      </div>
    </div>
    <div id="phs_msg" class="phs_msg" aria-live="polite"></div>
    <div style="text-align:right"><button id="cl" type="button">Close</button></div>
  </div>`;

  const setMsg = (txt, err) => {
    const m = $("#phs_msg");
    if(!m) return;
    m.textContent = txt || "";
    m.classList?.toggle?.("err", !!err);
  };
  const syncActiveInputs = () => {
    const total = ph.urls.length;
    const activeIdx = ph.i >= 0 ? ph.i : 0;
    const m = total && ph.meta[activeIdx] ? ph.meta[activeIdx] : null;
    const capIn = $("#phs_cap_in"), dateIn = $("#phs_date_in"), capSave = $("#phs_cap_save");
    if(capIn){
      if(typeof document === "undefined" || document.activeElement !== capIn) capIn.value = m?.caption || "";
      capIn.disabled = !total;
    }
    if(dateIn){
      if(typeof document === "undefined" || document.activeElement !== dateIn) dateIn.value = m?.date || "";
      dateIn.disabled = !total;
    }
    if(capSave) capSave.disabled = !total;
    const titleIn = $("#phs_title_in");
    if(titleIn && (typeof document === "undefined" || document.activeElement !== titleIn)) titleIn.value = ph.title || "";
    const px = $("#phs_px"), py = $("#phs_py"), prot = $("#phs_prot"), pscale = $("#phs_pscale");
    const canPlace = !!(total && (ph.layout === "polaroid" || ph.layout === "pinboard"));
    if(px){ if(typeof document === "undefined" || document.activeElement !== px) px.value = String(Math.round(m?.x ?? 50)); px.disabled = !canPlace; }
    if(py){ if(typeof document === "undefined" || document.activeElement !== py) py.value = String(Math.round(m?.y ?? 50)); py.disabled = !canPlace; }
    if(prot){ if(typeof document === "undefined" || document.activeElement !== prot) prot.value = String(Math.round(m?.rot ?? 0)); prot.disabled = !canPlace; }
    if(pscale){ if(typeof document === "undefined" || document.activeElement !== pscale) pscale.value = String(Math.round((m?.scale ?? 1) * 100)); pscale.disabled = !canPlace; }
    const frontBtn = $("#phs_front_btn"), pinBtn = $("#phs_pin_btn");
    if(frontBtn) frontBtn.disabled = !canPlace;
    if(pinBtn){
      pinBtn.disabled = !total;
      pinBtn.textContent = m?.pinned ? "Pinned 📌" : "Pin on Board";
      pinBtn.className = m?.pinned ? "on" : "";
    }
  };
  const render = refreshOpts => {
    const info = $("#phs_info");
    if(!info) return;
    const lay = PHOTO_LAYOUTS[ph.layout] || PHOTO_LAYOUTS.single;
    const fxObj = PHOTO_FX[ph.fx] || PHOTO_FX.none;
    const trObj = PHOTO_TRANSITIONS[ph.trans] || PHOTO_TRANSITIONS.fade;
    const evObj = PH_EVERY.find(e => e[0] === ph.every) || PH_EVERY[4];
    const surfObj = PHOTO_SURFACES[ph.surface] || PHOTO_SURFACES.classic;
    const frmObj = PHOTO_FRAMES[ph.frame] || PHOTO_FRAMES.classic;
    const activeBook = ph.books.find(b => b.id === ph.bookId);
    const bookTitle = activeBook ? activeBook.name : "Current Roll";
    const total = ph.urls.length;
    const idxStr = total ? `${Math.max(0, ph.i) + 1}/${total}` : "0";
    info.textContent = "";
    const hLine = document.createElement("div");
    const bEl = document.createElement("b");
    bEl.textContent = bookTitle;
    hLine.append(bEl, document.createTextNode(ph.on ? " (LIVE)" : " (Standby)"));
    const sLine1 = document.createElement("div");
    sLine1.className = "phs_meta_line";
    sLine1.textContent = `Photo ${idxStr} | ${lay.label} | ${surfObj.short} · ${frmObj.short} · ${fxObj.short}`;
    const sLine2 = document.createElement("div");
    sLine2.className = "phs_meta_line";
    sLine2.textContent = `Cadence: ${evObj[1]} | Motion: ${PHOTO_MOTIONS[ph.motion]?.label || "Ken Burns"} | Trans: ${trObj.short} | Local only`;
    info.append(hLine, sLine1, sLine2);

    const prevBox = $("#phs_prev"), prevMilk = $("#phs_prev_milk"), prevImg = $("#phs_prev_img"), prevVid = $("#phs_prev_vid"), prevSt = $("#phs_prev_stage"), prevHint = $("#phs_prev_hint"), sampleOv = $("#phs_sample_ov");
    const samples = !total ? photoGetSampleFrames() : [];
    const milkSurf = ph.surface === "milkdrop";
    if(prevBox?.dataset){
      prevBox.dataset.layout = ph.layout;
      prevBox.dataset.fx = ph.fx;
      prevBox.dataset.surface = ph.surface;
      prevBox.dataset.frame = ph.frame;
      prevBox.dataset.labels = ph.labels;
      prevBox.dataset.motion = ph.motion;
      prevBox.dataset.accent = ph.accent;
      prevBox.dataset.sample = total ? "" : "1";
    }
    if(prevMilk){
      prevMilk.hidden = !milkSurf;
      if(milkSurf){
        photoEnsureMilkDropPreviewReady();
        photoStudioPreviewMilkTick(performance.now());
      }
    }
    const milkBar = $("#phs_milk_bar"), milkLbl = $("#phs_milk_preset");
    if(milkBar) milkBar.hidden = !milkSurf;
    if(milkLbl) milkLbl.textContent = photoMilkPresetLabel();
    const heroIdx = total ? Math.max(0, ph.i) : 0;
    const heroUrl = total ? ph.urls[heroIdx] : (samples[0]?.url || "");
    const heroMeta = total ? (ph.meta[heroIdx] || {}) : {};
    const heroIsVid = !!(total && heroUrl && photoIsVideoMeta(heroMeta, heroUrl));
    if(prevImg && prevVid){
      if(heroUrl && ph.layout === "single"){
        if(heroIsVid){
          prevImg.removeAttribute?.("src");
          prevImg.hidden = true;
          prevVid.muted = true; prevVid.defaultMuted = true; prevVid.loop = true; prevVid.playsInline = true;
          if(prevVid.getAttribute?.("src") !== heroUrl) prevVid.src = heroUrl;
          prevVid.style.objectPosition = heroMeta.focus && heroMeta.focus !== "center" ? photoFocusPosCss(heroMeta.focus) : "";
          prevVid.hidden = false;
        } else {
          try{ prevVid.pause?.(); }catch{}
          prevVid.removeAttribute?.("src");
          try{ prevVid.load?.(); }catch{}
          prevVid.hidden = true;
          prevImg.src = heroUrl;
          prevImg.hidden = false;
        }
      } else {
        prevImg.removeAttribute?.("src");
        prevImg.hidden = true;
        try{ prevVid.pause?.(); }catch{}
        prevVid.removeAttribute?.("src");
        try{ prevVid.load?.(); }catch{}
        prevVid.hidden = true;
      }
    } else if(prevImg){
      if(heroUrl && ph.layout === "single" && !heroIsVid){
        prevImg.src = heroUrl;
        prevImg.hidden = false;
      } else {
        prevImg.removeAttribute?.("src");
        prevImg.hidden = true;
      }
    }
    if(prevSt && !refreshOpts?.placementOnly){
      if(total && ph.layout !== "single") photoRenderStageInto(prevSt, ph.layout, true);
      else if(!total && ph.layout !== "single" && samples.length){
        photoRenderStageInto(prevSt, ph.layout, true, {
          urls:samples.map(s => s.url),
          meta:samples.map(s => ({ caption:s.title, name:s.name, date:"Sample", focus:"center", pinned:false }))
        });
      } else photoClearStageEl(prevSt);
    }
    if(sampleOv) sampleOv.hidden = total > 0;
    if(prevHint){
      prevHint.hidden = !(total && (ph.layout === "polaroid" || ph.layout === "pinboard"));
    }
    photoRenderOverlays();
    photoSyncVideos();
    const qrBtn = $("#phs_qr_btn"), qrCard = $("#phs_qr_card"), qrBox = $("#phs_qr_box");
    if(qrBtn){
      qrBtn.className = phQr.room ? "on" : "";
      qrBtn.setAttribute?.("aria-expanded", String(!!phQr.open));
    }
    if(qrCard){
      qrCard.hidden = !phQr.open;
      if(phQr.open && qrBox) photoQrRenderInto(qrBox, false);
    }

    const rollBox = $("#phs_roll");
    const placementOnly = !!(refreshOpts && refreshOpts.placementOnly && $("#phs_layouts")?.children?.length);
    const indexOnly = !!(refreshOpts && refreshOpts.indexOnly && rollBox && total > 0 && rollBox.children?.length === total && rollBox.children[0]?.className?.includes("phs_thumb") && $("#phs_layouts")?.children?.length);
    if(!indexOnly && !placementOnly){
      const mkChips = (sel, entries, curVal, onPick) => {
        const box = $(sel);
        if(!box) return;
        box.textContent = "";
        for(const [val, lbl] of entries){
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = lbl;
          if(b.dataset) b.dataset.val = String(val);
          b.className = val === curVal ? "on" : "";
          b.onclick = () => onPick(val);
          box.append(b);
        }
      };
      const vibeBox = $("#phs_vibes");
      if(vibeBox){
        vibeBox.textContent = "";
        for(const v of Object.values(PHOTO_VIBES)){
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = v.label;
          if(b.dataset) b.dataset.vibe = v.id;
          b.className = (ph.layout === v.layout && ph.surface === v.surface && ph.frame === v.frame) ? "on" : "";
          b.onclick = () => { photoApplyVibe(v.id, true); setMsg("Applied vibe: " + v.label, false); };
          vibeBox.append(b);
        }
      }
      mkChips("#phs_layouts", Object.values(PHOTO_LAYOUTS).map(x => [x.id, x.short]), ph.layout, v => photoSetLayout(v, true));
      mkChips("#phs_surface", Object.values(PHOTO_SURFACES).map(x => [x.id, x.short]), ph.surface, v => photoSetSurface(v, true));
      mkChips("#phs_frame", Object.values(PHOTO_FRAMES).map(x => [x.id, x.short]), ph.frame, v => photoSetFrame(v, true));
      mkChips("#phs_labels", Object.values(PHOTO_LABELS).map(x => [x.id, x.short]), ph.labels, v => photoSetLabels(v, true));
      mkChips("#phs_motion", Object.values(PHOTO_MOTIONS).map(x => [x.id, x.short]), ph.motion, v => photoSetMotion(v, true));
      mkChips("#phs_fx", Object.values(PHOTO_FX).map(x => [x.id, x.short]), ph.fx, v => photoSetFx(v, true));
      mkChips("#phs_trans", Object.values(PHOTO_TRANSITIONS).map(x => [x.id, x.short]), ph.trans, v => photoSetTrans(v, true));
      mkChips("#phs_every", PH_EVERY.map(e => [e[0], e[2]]), ph.every, v => photoSetEvery(v, true));
      mkChips("#phs_pulse", [["off", "Off"], ["subtle", "Subtle"], ["strong", "Strong"]], ph.pulse, v => photoSetPulse(v, true));
      mkChips("#phs_title_pos", PHOTO_TITLE_POS, ph.titlePos, v => photoSetTitle(undefined, v, true));
      mkChips("#phs_focus", PHOTO_FOCUSES.map(f => [f[0], f[1]]), photoSanitizeFocus(ph.meta[Math.max(0, ph.i)]?.focus), v => photoSetFocus(Math.max(0, ph.i), v));
      mkChips("#phs_accent", Object.values(PHOTO_ACCENTS).map(x => [x.id, x.short]), ph.accent, v => photoSetAccent(v, true));

      const kbBtn = $("#phs_kb"), shufBtn = $("#phs_shuf"), pauseBtn = $("#phs_vid_pause"), arrBtn = $("#phs_arrange"), tvBtn = $("#phs_tv"), fullBtn = $("#phs_full"), fmtBtn = $("#phs_export_fmt");
      if(kbBtn){ kbBtn.textContent = ph.kenBurns ? "Ken Burns: ON" : "Ken Burns: OFF"; kbBtn.className = ph.kenBurns ? "on" : ""; }
      if(shufBtn){ shufBtn.textContent = ph.shuffle ? "Shuffle: ON" : "Shuffle: OFF"; shufBtn.className = ph.shuffle ? "on" : ""; }
      if(pauseBtn){ pauseBtn.textContent = ph.motionPaused ? "Resume Motion" : "Pause Motion"; pauseBtn.className = ph.motionPaused ? "on" : ""; }
      if(arrBtn) arrBtn.disabled = !total;
      if(tvBtn) tvBtn.disabled = !total;
      if(fullBtn) fullBtn.disabled = !total;
      if(fmtBtn){
        fmtBtn.textContent = ph.exportFmt === "story" ? "9:16" : "16:9";
        fmtBtn.className = ph.exportFmt === "story" ? "on" : "";
      }
      const brIn = $("#phs_bright"), brV = $("#phs_brightv");
      if(brIn) brIn.value = String(Math.round(ph.bright * 100));
      if(brV) brV.textContent = Math.round(ph.bright * 100) + "%";

      const simsBody = $("#phs_sims_body"), simsTog = $("#phs_sims_tog");
      if(simsBody) simsBody.hidden = !ph.simsOpen;
      if(simsTog) simsTog.textContent = "Decorator Controls (Crop, Tilt, Size, Pins, Notes & Stickers) " + (ph.simsOpen ? "▴" : "▾");

      const notesList = $("#phs_notes_list");
      if(notesList){
        notesList.textContent = "";
        for(const nt of ph.notes){
          const row = document.createElement("div");
          row.className = "phs_note_row";
          const sw = document.createElement("span");
          sw.className = "phs_note_sw ph_note_" + nt.color;
          const tx = document.createElement("span");
          tx.className = "phs_note_tx";
          tx.textContent = nt.text;
          const del = document.createElement("button");
          del.type = "button";
          del.textContent = "×";
          del.title = "Delete note";
          del.onclick = () => photoNoteRemove(nt.id);
          row.append(sw, tx, del);
          notesList.append(row);
        }
      }
      const stkBar = $("#phs_stickers_bar"), stkList = $("#phs_stickers_list");
      if(stkBar){
        stkBar.textContent = "";
        for(const sk of Object.values(PHOTO_STICKERS)){
          const b = document.createElement("button");
          b.type = "button";
          if(b.dataset) b.dataset.stkKind = sk.id;
          const ic = document.createElement("canvas");
          ic.width = 20; ic.height = 20;
          ic.style.verticalAlign = "middle";
          ic.style.marginRight = "4px";
          const sctx = ic.getContext?.("2d");
          if(sctx) photoDrawSticker(sctx, sk.id, 10, 10, 8, 0);
          b.append(ic, sk.short);
          b.title = "Add " + sk.label + " sticker";
          b.onclick = () => {
            const added = photoStickerAdd(sk.id);
            if(added) setMsg("Added sticker: " + sk.label, false);
          };
          stkBar.append(b);
        }
      }
      if(stkList){
        stkList.textContent = "";
        for(const st of ph.stickers){
          const meta = PHOTO_STICKERS[st.kind] || PHOTO_STICKERS.pin;
          const chip = document.createElement("div");
          chip.className = "phs_stk_chip";
          if(chip.dataset) chip.dataset.sticker = st.id;
          const lbl = document.createElement("span");
          lbl.textContent = meta.short;
          const rotB = document.createElement("button");
          rotB.type = "button";
          rotB.textContent = "↻";
          rotB.title = "Rotate sticker";
          rotB.onclick = () => photoStickerUpdate(st.id, { rot: ((st.rot + 15 + 28) % 56) - 28 });
          const delB = document.createElement("button");
          delB.type = "button";
          delB.textContent = "×";
          delB.title = "Remove sticker";
          delB.onclick = () => photoStickerRemove(st.id);
          chip.append(lbl, rotB, delB);
          stkList.append(chip);
        }
      }

      const booksBox = $("#phs_books");
      if(booksBox){
        booksBox.textContent = "";
        const defB = document.createElement("button");
        defB.type = "button";
        defB.textContent = "Current Roll";
        defB.className = ph.bookId === PHOTO_DEFAULT_BOOK_ID ? "on" : "";
        defB.onclick = () => photoUseBook(PHOTO_DEFAULT_BOOK_ID).catch(e => setMsg(e?.message || "Load failed", true));
        booksBox.append(defB);
        for(const bk of ph.books){
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = `${bk.name} (${bk.count})`;
          if(b.dataset) b.dataset.book = bk.id;
          b.className = ph.bookId === bk.id ? "on" : "";
          b.onclick = () => photoUseBook(bk.id).catch(e => setMsg(e?.message || "Load failed", true));
          booksBox.append(b);
        }
      }
      const renBtn = $("#phs_book_ren"), delBtn = $("#phs_book_del");
      const isNamed = ph.bookId !== PHOTO_DEFAULT_BOOK_ID;
      if(renBtn) renBtn.disabled = !isNamed;
      if(delBtn) delBtn.disabled = !isNamed;

      if(rollBox){
        const prevScroll = rollBox.scrollTop || 0;
        rollBox.textContent = "";
        if(!total){
          const emp = document.createElement("div");
          emp.className = "phs_empty";
          emp.textContent = "No photos in this scrapbook yet. Click Add Photos or Load Demo Scrapbook.";
          rollBox.append(emp);
        } else {
          for(let k = 0; k < total; k++){
            const m = ph.meta[k] || {};
            const item = document.createElement("div");
            item.className = "phs_thumb" + (k === ph.i ? " on" : "") + (m.pinned ? " pinned" : "");
            const pick = document.createElement("button");
            pick.type = "button";
            pick.className = "phs_thumb_pick";
            const im = document.createElement("img");
            const isVidThumb = photoIsVideoMeta(m, ph.urls[k]);
            const isGifThumb = !isVidThumb && photoMediaKind(m.mime, m.name) === "gif";
            if(isVidThumb){
              const cachedPoster = ph.posters?.get?.(ph.urls[k])?.dataUrl;
              im.src = cachedPoster || photoGetSampleFrames()[k % PHOTO_DEMO_SPECS.length]?.url || "";
              if(!cachedPoster) photoCaptureVideoPoster(ph.urls[k], k);
            } else {
              im.src = ph.urls[k];
            }
            im.alt = "";
            im.draggable = false;
            const lbl = document.createElement("span");
            const smartNm = photoLooksLikeFilename(m.name) ? ("Photo " + (k + 1)) : m.name;
            lbl.textContent = m.caption || smartNm || ("Photo " + (k + 1));
            pick.append(im, lbl);
            if(isVidThumb || isGifThumb){
              const badge = document.createElement("em");
              badge.className = "phs_media_badge" + (isVidThumb ? " vid" : "");
              const dur = m.dur || ph.posters?.get?.(ph.urls[k])?.dur || 0;
              badge.textContent = isVidThumb ? (dur > 0 ? ("VIDEO " + photoFormatDur(dur)) : "VIDEO") : "GIF";
              pick.append(badge);
            }
            pick.onclick = () => {
              if(!ph.on && ph.urls.length) bgUse("photo").then(() => photoShow(0, { exactIndex:k }));
              else photoShow(0, { exactIndex:k });
            };
            const acts = document.createElement("div");
            acts.className = "phs_thumb_acts";
            const mkAct = (cls, txt, ttl, dis, fn) => {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = cls;
              btn.textContent = txt;
              btn.title = ttl;
              btn.disabled = !!dis;
              btn.onclick = ev => { ev?.stopPropagation?.(); fn(); };
              return btn;
            };
            acts.append(
              mkAct("phs_thumb_mv", "◂", "Move earlier", k === 0, () => photoMoveIndex(k, k - 1)),
              mkAct("phs_thumb_mv", "▸", "Move later", k === total - 1, () => photoMoveIndex(k, k + 1)),
              mkAct("phs_thumb_pin" + (m.pinned ? " on" : ""), "📌", m.pinned ? "Unpin" : "Pin on board", false, () => photoTogglePin(k)),
              mkAct("phs_thumb_del", "×", "Remove photo", false, () => photoRemoveAt(k))
            );
            item.append(pick, acts);
            rollBox.append(item);
          }
        }
        if(prevScroll) rollBox.scrollTop = prevScroll;
      }
    } else if(indexOnly && rollBox){
      const kids = rollBox.children;
      for(let k = 0; k < kids.length; k++){
        const item = kids[k];
        const isOn = k === ph.i;
        item.className = "phs_thumb" + (isOn ? " on" : "") + (ph.meta[k]?.pinned ? " pinned" : "");
        item.classList?.toggle?.("on", isOn);
      }
    }
    syncActiveInputs();
  };

  ph.studioRefresh = render;
  $("#phs_add").onclick = () => photoPick();
  if($("#phs_prep")) $("#phs_prep").onclick = () => photoPrepOpen();
  if($("#phs_sov_add")) $("#phs_sov_add").onclick = () => photoPick();
  if($("#phs_sov_demo")) $("#phs_sov_demo").onclick = () => $("#phs_demo")?.click();
  if($("#phs_sov_qr")) $("#phs_sov_qr").onclick = () => $("#phs_qr_btn")?.click();
  if($("#phs_qr_btn")) $("#phs_qr_btn").onclick = async () => {
    phQr.open = phQr.room ? !phQr.open : true;
    render({ placementOnly:true });
    if(phQr.open && !phQr.room) await photoQrStart();
  };
  if($("#phs_qr_hide")) $("#phs_qr_hide").onclick = () => {
    phQr.open = false;
    if($("#phs_qr_card")) $("#phs_qr_card").hidden = true;
    render({ placementOnly:true });
  };
  const dropEl = $("#phs_drop");
  if(dropEl){
    dropEl.onclick = () => photoPick();
    dropEl.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault?.(); photoPick(); } };
    dropEl.addEventListener?.("dragover", e => { e.preventDefault?.(); dropEl.classList?.add?.("drag"); });
    dropEl.addEventListener?.("dragleave", () => dropEl.classList?.remove?.("drag"));
    dropEl.addEventListener?.("drop", async e => {
      e.preventDefault?.();
      e.stopPropagation?.();
      dropEl.classList?.remove?.("drag");
      const dropped = typeof mugenReadDropItems === "function" ? await mugenReadDropItems(e.dataTransfer) : [...(e.dataTransfer?.files || [])];
      if(dropped.length){
        const res = await photoAdd(dropped);
        if(res?.rejected && res.rejectedReasons?.length){
          setMsg(res.rejectedReasons[0] + " — click Convert Media... to fix incompatible files", true);
        }
      }
    });
  }
  if($("#phs_full")) $("#phs_full").onclick = async () => {
    if(!ph.urls.length) return setMsg("Add photos or Load Demo Scrapbook first", true);
    if(!ph.on) await bgUse("photo");
    resetBonusCleanup(null);
    if($("#setupBody")) $("#setupBody").innerHTML = "";
    $("#setup")?.classList?.remove?.("show");
    photoSyncVideos();
    if(typeof goFull === "function") goFull();
  };
  if($("#phs_export")) $("#phs_export").onclick = async () => {
    try{
      const res = await photoDownloadPoster({ format: ph.exportFmt });
      setMsg(`Saved PNG Poster (${res.width}×${res.height})`, false);
    }catch(e){ setMsg(e?.message || "Could not export PNG poster", true); }
  };
  if($("#phs_export_fmt")) $("#phs_export_fmt").onclick = () => {
    ph.exportFmt = ph.exportFmt === "story" ? "landscape" : "story";
    render();
    setMsg("Poster format: " + (ph.exportFmt === "story" ? "9:16 Mobile Story (1080×1920)" : "16:9 Landscape (1600×900)"), false);
  };
  if($("#phs_export_jcard")) $("#phs_export_jcard").onclick = async () => {
    try{
      const res = await photoDownloadPoster({ format:"jcard" });
      setMsg(`Saved Cassette J-Card (${res.width}×${res.height})`, false);
    }catch(e){ setMsg(e?.message || "Could not export Cassette J-Card", true); }
  };
  if($("#phs_songkit")) $("#phs_songkit").onclick = () => songKitOpen(typeof S === "object" ? S.track?.uri : "");
  if($("#phs_vid_pause")) $("#phs_vid_pause").onclick = () => {
    photoSetMotionPaused(!ph.motionPaused);
    setMsg(ph.motionPaused ? "Scrapbook motion paused" : "Scrapbook motion resumed", false);
  };
  if($("#phs_milk_prev")) $("#phs_milk_prev").onclick = () => {
    if(typeof stepPreset === "function"){ stepPreset(-1); render({ placementOnly:true }); if($("#phs_milk_preset")) $("#phs_milk_preset").textContent = photoMilkPresetLabel(); }
  };
  if($("#phs_milk_next")) $("#phs_milk_next").onclick = () => {
    if(typeof stepPreset === "function"){ stepPreset(1); render({ placementOnly:true }); if($("#phs_milk_preset")) $("#phs_milk_preset").textContent = photoMilkPresetLabel(); }
  };
  if($("#phs_milk_rnd")) $("#phs_milk_rnd").onclick = () => {
    if(typeof setPreset === "function" && typeof rndPick === "function"){ setPreset(rndPick()); render({ placementOnly:true }); if($("#phs_milk_preset")) $("#phs_milk_preset").textContent = photoMilkPresetLabel(); }
  };
  $("#phs_arrange").onclick = () => photoArrangeSet(true);
  $("#phs_tv").onclick = async () => {
    if(!ph.urls.length) return setMsg("Add photos first", true);
    if(!ph.on) await bgUse("photo");
    if(typeof enterTV === "function") enterTV();
  };
  $("#phs_demo").onclick = () => photoLoadDemoScrapbook().then(r => {
    if(r?.ok) setMsg("Demo scrapbook loaded (4 procedural frames)", false);
  }).catch(e => setMsg(e?.message || "Failed generating demo scrapbook", true));
  $("#phs_prev_btn").onclick = () => {
    if(!ph.urls.length) return setMsg("Add photos first", true);
    if(!ph.on) bgUse("photo").then(() => photoShow(-1));
    else photoShow(-1);
  };
  $("#phs_next_btn").onclick = () => {
    if(!ph.urls.length) return setMsg("Add photos first", true);
    if(!ph.on) bgUse("photo").then(() => photoShow(1));
    else photoShow(1);
  };
  $("#phs_shuf").onclick = () => photoSetShuffle(!ph.shuffle, true);
  $("#phs_wall").onclick = () => { setWall(!wall); render(); };
  $("#phs_milk").onclick = () => { bgUse("milk"); render(); };
  $("#phs_kb").onclick = () => photoSetKenBurns(!ph.kenBurns, true);
  $("#phs_bright").oninput = e => photoSetBright(+e.target.value / 100);
  if($("#phs_title_in")){
    $("#phs_title_in").oninput = e => photoSetTitle(e.target.value, undefined, true);
  }
  if($("#phs_sims_tog")){
    $("#phs_sims_tog").onclick = () => { ph.simsOpen = !ph.simsOpen; render({ placementOnly:true }); if($("#phs_sims_body")) $("#phs_sims_body").hidden = !ph.simsOpen; if($("#phs_sims_tog")) $("#phs_sims_tog").textContent = "Decorator Controls (Crop, Tilt, Size, Pins, Notes & Stickers) " + (ph.simsOpen ? "▴" : "▾"); };
  }
  if($("#phs_pin_btn")) $("#phs_pin_btn").onclick = () => { if(ph.urls.length) photoTogglePin(Math.max(0, ph.i)); };
  if($("#phs_reset_pos")) $("#phs_reset_pos").onclick = () => photoResetPlacements();
  if($("#phs_front_btn")) $("#phs_front_btn").onclick = () => {
    if(ph.urls.length) photoSetPlacement(Math.max(0, ph.i), { z:Math.min(40, ++ph.topZ) });
  };
  const bindSl = (sel, fn) => {
    const el = $(sel);
    if(!el) return;
    el.oninput = () => {
      if(!ph.urls.length) return;
      fn(Math.max(0, ph.i), Number(el.value));
    };
  };
  bindSl("#phs_px", (idx, v) => photoSetPlacement(idx, { x:v }));
  bindSl("#phs_py", (idx, v) => photoSetPlacement(idx, { y:v }));
  bindSl("#phs_prot", (idx, v) => photoSetPlacement(idx, { rot:v }));
  bindSl("#phs_pscale", (idx, v) => photoSetPlacement(idx, { scale:v / 100 }));
  if($("#phs_note_add")){
    $("#phs_note_add").onclick = () => {
      const inp = $("#phs_note_in"), col = $("#phs_note_col")?.value || "butter";
      const nt = photoNoteAdd(inp?.value || "", col);
      if(nt){ if(inp) inp.value = ""; setMsg("Sticky note added", false); }
    };
  }
  if($("#phs_note_in")){
    $("#phs_note_in").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault?.(); $("#phs_note_add")?.click(); } };
  }
  $("#phs_book_save").onclick = async () => {
    try{
      const nm = $("#phs_book_name")?.value || "";
      const ent = await photoBookSave(nm);
      if($("#phs_book_name")) $("#phs_book_name").value = "";
      setMsg("Saved scrapbook: " + ent.name, false);
    }catch(e){ setMsg(e?.message || "Could not save scrapbook", true); }
  };
  $("#phs_book_ren").onclick = async () => {
    try{
      const nm = $("#phs_book_name")?.value || "";
      await photoBookRename(ph.bookId, nm);
      if($("#phs_book_name")) $("#phs_book_name").value = "";
      setMsg("Scrapbook renamed", false);
    }catch(e){ setMsg(e?.message || "Could not rename scrapbook", true); }
  };
  $("#phs_book_del").onclick = async () => {
    try{
      await photoBookDelete(ph.bookId);
      setMsg("Scrapbook deleted", false);
    }catch(e){ setMsg(e?.message || "Could not delete scrapbook", true); }
  };
  let clearArmTimer = 0;
  $("#phs_clear").onclick = () => {
    const cb = $("#phs_clear");
    if(!ph.urls.length){ photoForgetAll(); return; }
    if(!cb.classList.contains("armed")){
      cb.classList.add("armed");
      cb.textContent = "Confirm Clear?";
      clearTimeout(clearArmTimer);
      clearArmTimer = setTimeout(() => { cb.classList.remove("armed"); cb.textContent = "Clear Roll"; }, 3500);
      return;
    }
    clearTimeout(clearArmTimer);
    cb.classList.remove("armed");
    cb.textContent = "Clear Roll";
    photoForgetAll();
  };
  const saveActiveMeta = async () => {
    if(!ph.urls.length) return;
    const activeIdx = Math.max(0, ph.i);
    await photoSetCaption(activeIdx, $("#phs_cap_in")?.value || "");
    if($("#phs_date_in")) await photoSetDate(activeIdx, $("#phs_date_in").value || "");
    setMsg("Caption updated", false);
  };
  $("#phs_cap_save").onclick = saveActiveMeta;
  if($("#phs_cap_in")) $("#phs_cap_in").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault?.(); saveActiveMeta(); } };
  if($("#phs_date_in")) $("#phs_date_in").onkeydown = e => { if(e.key === "Enter"){ e.preventDefault?.(); saveActiveMeta(); } };
  const suPhoto = $("#setup");
  if(suPhoto) suPhoto._onCancel = () => photoSyncVideos();
  $("#cl").onclick = () => { if(typeof closeSetupModal === "function") closeSetupModal(); else { resetBonusCleanup(null); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); } photoSyncVideos(); };
  resetBonusCleanup(() => { ph.studioRefresh = null; photoSyncVideos(); });
  render();
  photoLoad().then(() => render()).catch(() => {});
  $("#setup").classList.add("show");
}

function photoPrepSafeShellName(name){
  const base = String(name || "input.media").split(/[\\/]/).pop() || "input.media";
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "").slice(0, 80);
  return cleaned || "clip.bin";
}
function photoPrepSingleQuoteShell(s){
  return "'" + String(s || "").replace(/'/g, "'\\''") + "'";
}
function photoPrepBuildCommands(filename, target = "webp"){
  const safeIn = photoPrepSafeShellName(filename);
  const stem = safeIn.replace(/\.[^.]+$/, "") || "clip";
  const t = ["webp", "jpeg", "mp4", "webm", "gif"].includes(target) ? target : "webp";
  const ext = t === "jpeg" ? "jpg" : t;
  const outName = `${stem}-dayamp.${ext}`;
  const qIn = photoPrepSingleQuoteShell(safeIn);
  const qOut = photoPrepSingleQuoteShell(outName);
  const qMp4 = photoPrepSingleQuoteShell(`${stem}-dayamp.mp4`);
  const qWebp = photoPrepSingleQuoteShell(`${stem}-dayamp.webp`);
  const qJpg = photoPrepSingleQuoteShell(`${stem}-dayamp.jpg`);

  let ffmpegCmd = "";
  if(t === "mp4"){
    ffmpegCmd = `ffmpeg -y -i ${qIn} -an -t 15 -vf "scale='min(1280,iw)':-2,fps=24" -c:v libx264 -pix_fmt yuv420p -movflags +faststart ${qMp4}`;
  } else if(t === "webm"){
    ffmpegCmd = `ffmpeg -y -i ${qIn} -an -t 15 -vf "scale='min(1280,iw)':-2,fps=24" -c:v libvpx-vp9 -b:v 1.5M ${qOut}`;
  } else if(t === "gif"){
    ffmpegCmd = `ffmpeg -y -i ${qIn} -an -t 5 -vf "fps=10,scale='min(480,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" ${qOut}`;
  } else {
    ffmpegCmd = `ffmpeg -y -i ${qIn} -frames:v 1 -vf "scale='min(1920,iw)':-2" ${qOut}`;
  }
  const imageCmd = `magick ${qIn} -auto-orient -resize '1920x1920>' ${t === "jpeg" ? qJpg : qWebp}`;
  const heifCmd = `heif-convert ${qIn} ${qJpg}`;
  const macSipsCmd = `sips -s format jpeg ${qIn} --out ${qJpg}`;
  const scriptText = [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    `# DayAmp Scrapbook Media Prep (${t.toUpperCase()})`,
    `if [ "$#" -lt 1 ]; then echo "Usage: $0 <input-file...>"; exit 1; fi`,
    `for f in "$@"; do`,
    `  base="\${f%.*}"`,
    `  case "${t}" in`,
    `    mp4) ffmpeg -y -i "$f" -an -t 15 -vf "scale='min(1280,iw)':-2,fps=24" -c:v libx264 -pix_fmt yuv420p -movflags +faststart "\${base}-dayamp.mp4" ;;`,
    `    webm) ffmpeg -y -i "$f" -an -t 15 -vf "scale='min(1280,iw)':-2,fps=24" -c:v libvpx-vp9 -b:v 1.5M "\${base}-dayamp.webm" ;;`,
    `    gif) ffmpeg -y -i "$f" -an -t 5 -vf "fps=10,scale='min(480,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" "\${base}-dayamp.gif" ;;`,
    `    jpeg) magick "$f" -auto-orient -resize '1920x1920>' "\${base}-dayamp.jpg" || sips -s format jpeg "$f" --out "\${base}-dayamp.jpg" ;;`,
    `    *) magick "$f" -auto-orient -resize '1920x1920>' "\${base}-dayamp.webp" || ffmpeg -y -i "$f" -frames:v 1 "\${base}-dayamp.webp" ;;`,
    `  esac`,
    `done`,
    ""
  ].join("\n");
  return { safeIn, outName, ffmpegCmd, imageCmd, heifCmd, macSipsCmd, scriptText };
}
async function photoPrepConvertImage(file, opts = {}){
  if(!file) throw new Error("No file selected");
  if(typeof document === "undefined") throw new Error("Browser canvas required");
  const target = opts.target === "jpeg" ? "jpeg" : opts.target === "gif" ? "gif" : "webp";
  const maxDim = Math.max(160, Math.min(2560, Math.trunc(opts.maxDim || (target === "gif" ? 360 : 1920))));
  const mimeOut = target === "jpeg" ? "image/jpeg" : target === "gif" ? "image/gif" : "image/webp";
  const stem = photoPrepSafeShellName(file.name).replace(/\.[^.]+$/, "") || "converted";
  const ext = target === "jpeg" ? "jpg" : target;

  let src = null, revokeUrl = "";
  try{
    if(typeof createImageBitmap === "function"){
      try{ src = await createImageBitmap(file); }catch{}
    }
    if(!src){
      revokeUrl = URL.createObjectURL(file);
      src = await photoLoadCanvasImg(revokeUrl);
    }
    if(!src) throw new Error("Browser could not decode this image natively — use the local ffmpeg/heif-convert command below");
    const sw = src.width || src.naturalWidth || 640, sh = src.height || src.naturalHeight || 480;
    const sc = Math.min(1, maxDim / Math.max(1, sw, sh));
    const w = Math.max(16, Math.round(sw * sc)), h = Math.max(16, Math.round(sh * sc));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext?.("2d");
    if(!g) throw new Error("Canvas 2D unavailable");
    if(target === "jpeg"){ g.fillStyle = "#000000"; g.fillRect(0, 0, w, h); }
    g.drawImage(src, 0, 0, w, h);
    let outBlob = null;
    if(target === "gif"){
      const imgData = g.getImageData?.(0, 0, w, h);
      if(!imgData?.data) throw new Error("Pixel read failed");
      const u8 = photoEncodeGif89a([imgData.data], w, h, 15);
      outBlob = new Blob([u8], { type:"image/gif" });
    } else {
      outBlob = await new Promise(r => cv.toBlob(r, mimeOut, 0.88));
    }
    if(!outBlob || !outBlob.size) throw new Error("Conversion produced empty output");
    const outName = `${stem}.${ext}`;
    let outFile = outBlob;
    try{ outFile = new File([outBlob], outName, { type:mimeOut }); }catch{ outBlob.name = outName; }
    return { file:outFile, blob:outBlob, mime:mimeOut, width:w, height:h, name:outName };
  } finally {
    try{ src?.close?.(); }catch{}
    if(revokeUrl) try{ URL.revokeObjectURL(revokeUrl); }catch{}
  }
}
async function photoPrepConvertVideo(file, opts = {}){
  if(!file) throw new Error("No video selected");
  if(typeof document === "undefined") throw new Error("Browser video pipeline unavailable");
  const target = ["webp", "jpeg", "gif", "webm"].includes(opts.target) ? opts.target : "webm";
  const maxDim = Math.max(160, Math.min(1920, Math.trunc(opts.maxDim || (target === "gif" ? 320 : 960))));
  const maxSec = Math.max(1, Math.min(15, Number(opts.maxSec) || (target === "gif" ? 4 : 10)));
  const stem = photoPrepSafeShellName(file.name).replace(/\.[^.]+$/, "") || "clip";
  const objUrl = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = "auto";
  try{
    await new Promise((resolve, reject) => {
      const tmr = setTimeout(() => reject(new Error("Video metadata timed out (unsupported codec? Use local ffmpeg below)")), 4000);
      v.onloadeddata = () => { clearTimeout(tmr); resolve(); };
      v.onerror = () => { clearTimeout(tmr); reject(new Error("Browser cannot decode this video codec — use local ffmpeg below")); };
      v.src = objUrl;
    });
    const vw = v.videoWidth || 320, vh = v.videoHeight || 180;
    const sc = Math.min(1, maxDim / Math.max(1, vw, vh));
    const w = Math.max(16, Math.round((vw * sc) / 2) * 2), h = Math.max(16, Math.round((vh * sc) / 2) * 2);
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext?.("2d");
    if(!g) throw new Error("Canvas 2D unavailable");

    if(target === "webp" || target === "jpeg"){
      if(Number.isFinite(v.duration) && v.duration > 0.25){
        try{
          await new Promise(res => {
            const tm = setTimeout(res, 1200);
            v.onseeked = () => { clearTimeout(tm); res(); };
            v.currentTime = Math.min(0.25, v.duration * 0.25);
          });
        }catch{}
      }
      g.drawImage(v, 0, 0, w, h);
      const mimeOut = target === "jpeg" ? "image/jpeg" : "image/webp";
      const blob = await new Promise(r => cv.toBlob(r, mimeOut, 0.88));
      if(!blob) throw new Error("Frame capture failed");
      const outName = `${stem}-still.${target === "jpeg" ? "jpg" : "webp"}`;
      let outFile = blob;
      try{ outFile = new File([blob], outName, { type:mimeOut }); }catch{ blob.name = outName; }
      return { file:outFile, blob, mime:mimeOut, width:w, height:h, name:outName };
    }

    if(target === "gif"){
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? Math.min(maxSec, v.duration) : Math.min(maxSec, 2.5);
      const count = Math.max(4, Math.min(20, Math.round(dur * 5)));
      const frames = [];
      for(let i = 0; i < count; i++){
        const seekT = (i / Math.max(1, count - 1)) * Math.max(0.1, dur - 0.08);
        try{
          await new Promise(res => {
            const tm = setTimeout(res, 700);
            v.onseeked = () => { clearTimeout(tm); res(); };
            v.currentTime = seekT;
          });
        }catch{}
        g.drawImage(v, 0, 0, w, h);
        const imgData = g.getImageData?.(0, 0, w, h);
        if(imgData?.data) frames.push(imgData.data);
      }
      if(!frames.length) throw new Error("No video frames captured for GIF");
      const delayCs = Math.max(6, Math.round((dur / frames.length) * 100));
      const u8 = photoEncodeGif89a(frames, w, h, delayCs);
      const blob = new Blob([u8], { type:"image/gif" });
      if(blob.size > PHOTO_LIMITS.maxFileBytes) throw new Error("Converted GIF exceeds 30 MB limit — lower Max Width or Max Duration");
      const outName = `${stem}.gif`;
      let outFile = blob;
      try{ outFile = new File([blob], outName, { type:"image/gif" }); }catch{ blob.name = outName; }
      return { file:outFile, blob, mime:"image/gif", width:w, height:h, name:outName };
    }

    if(typeof MediaRecorder !== "function" || typeof cv.captureStream !== "function"){
      throw new Error("MediaRecorder WebM transcoding unavailable here — use local ffmpeg command below");
    }
    const stream = cv.captureStream(24);
    const recMime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(m => MediaRecorder.isTypeSupported?.(m)) || "video/webm";
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType:recMime, videoBitsPerSecond:1400000 });
    rec.ondataavailable = ev => { if(ev?.data?.size) chunks.push(ev.data); };
    const stopped = new Promise(res => { rec.onstop = res; });
    v.currentTime = 0;
    v.loop = false;
    rec.start(150);
    await v.play().catch(() => {});
    let rafId = 0, timerId = 0;
    const stopAt = performance.now() + Math.min(maxSec, Number.isFinite(v.duration) && v.duration > 0 ? v.duration : maxSec) * 1000;
    await new Promise(res => {
      const drawStep = () => {
        if(v.ended || performance.now() >= stopAt){ clearTimeout(timerId); cancelAnimationFrame(rafId); return res(); }
        g.drawImage(v, 0, 0, w, h);
        rafId = requestAnimationFrame(drawStep);
      };
      timerId = setTimeout(() => { cancelAnimationFrame(rafId); res(); }, Math.round(maxSec * 1000 + 250));
      drawStep();
    });
    if(rec.state !== "inactive") rec.stop();
    await stopped;
    stream.getTracks?.().forEach?.(t => t.stop?.());
    const blob = new Blob(chunks, { type:"video/webm" });
    if(!blob.size) throw new Error("Empty WebM recording — try Animated GIF or local ffmpeg");
    if(blob.size > PHOTO_LIMITS.maxFileBytes) throw new Error("Converted WebM exceeds 30 MB — reduce Max Width or Duration");
    const outName = `${stem}.webm`;
    let outFile = blob;
    try{ outFile = new File([blob], outName, { type:"video/webm" }); }catch{ blob.name = outName; }
    return { file:outFile, blob, mime:"video/webm", width:w, height:h, name:outName };
  } finally {
    try{ v.pause?.(); v.removeAttribute?.("src"); v.load?.(); }catch{}
    try{ URL.revokeObjectURL(objUrl); }catch{}
  }
}
function photoPrepOpen(opts = {}){
  if(typeof document === "undefined") return;
  resetBonusCleanup(null);
  $("#setup .h").textContent = "DayPrep · Scrapbook Media Converter";
  $("#setupBody").innerHTML = `<div id="prep_wrap">
    <div class="prep_card">
      <div class="prep_row" style="justify-content:space-between">
        <div><b>Convert incompatible or oversized media into DayAmp Scrapbook formats</b><div class="prep_stat">Converts photos (BMP/PNG/RAW-decoded -> WebP/JPEG/GIF) &amp; short clips (-> WebM/GIF/Still Frame) locally in your browser, or generates safe <code>ffmpeg</code> / <code>magick</code> / <code>heif-convert</code> commands for HEIC/HEVC/MKV/SVG.</div></div>
        <button type="button" id="prep_back">Back to Scrapbook</button>
      </div>
    </div>
    <div id="prep_drop" role="button" tabindex="0">Drop files to inspect or convert (HEIC, SVG, MKV, oversized GIF/MP4, WebP, PNG…) or click to pick</div>
    <input id="prep_file" type="file" multiple hidden accept="*/*">
    <div class="prep_card">
      <div class="prep_row prep_opts">
        <div class="prep_field prep_field_target">
          <label class="prep_lbl" for="prep_target">Target Format</label>
          <select id="prep_target">
            <option value="webp">WebP Photo (compact Scrapbook default)</option>
            <option value="jpeg">JPEG Photo (universal)</option>
            <option value="gif">Animated GIF Loop (up to 4s)</option>
            <option value="webm">Looping WebM Video Clip (muted)</option>
            <option value="mp4">MP4 H.264 Loop (CLI command target)</option>
          </select>
        </div>
        <div class="prep_field prep_field_dim">
          <label class="prep_lbl" for="prep_maxdim">Max Width</label>
          <select id="prep_maxdim">
            <option value="1920">1920 px HD</option>
            <option value="1280" selected>1280 px Balanced</option>
            <option value="720">720 px Light</option>
            <option value="360">360 px GIF</option>
          </select>
        </div>
        <div class="prep_field prep_field_sec">
          <label class="prep_lbl" for="prep_maxsec">Max Sec</label>
          <select id="prep_maxsec">
            <option value="4">4 s</option>
            <option value="8" selected>8 s</option>
            <option value="15">15 s</option>
          </select>
        </div>
      </div>
    </div>
    <div class="prep_card">
      <div class="prep_row" style="justify-content:space-between;margin-bottom:4px">
        <span class="prep_lbl">Queued Files</span>
        <span class="prep_row"><button type="button" id="prep_pick" class="prep_pri">Choose Files…</button><button type="button" id="prep_clr">Clear List</button></span>
      </div>
      <div class="prep_list" id="prep_list"></div>
    </div>
    <details class="prep_card" id="prep_cli_card">
      <summary class="prep_row" style="justify-content:space-between;cursor:pointer">
        <span class="prep_lbl">Desktop / Offline CLI Commands</span>
        <span class="prep_stat">Show / Hide ▾</span>
      </summary>
      <div class="prep_row" style="justify-content:flex-end;margin-bottom:5px"><button type="button" id="prep_copy_cmd">Copy ffmpeg Cmd</button><button type="button" id="prep_dl_sh">Download dayamp-prep.sh</button></div>
      <pre class="prep_cli" id="prep_cli_out"></pre>
    </details>
    <div id="prep_msg" aria-live="polite"></div>
    <div style="text-align:right"><button id="cl" type="button">Close</button></div>
  </div>`;

  const queue = [];
  const setMsg = (txt, err) => {
    const m = $("#prep_msg");
    if(!m) return;
    m.textContent = txt || "";
    m.classList?.toggle?.("err", !!err);
  };
  const refreshCli = () => {
    const target = $("#prep_target")?.value || "webp";
    const sampleName = queue[0]?.name || "clip.mov";
    const cmds = photoPrepBuildCommands(sampleName, target);
    if($("#prep_cli_out")){
      $("#prep_cli_out").textContent =
        `# Video / general -> ${cmds.outName}\n${cmds.ffmpegCmd}\n\n# Photos / HEIC / RAW\n${cmds.imageCmd}\n${cmds.heifCmd}   # or macOS: ${cmds.macSipsCmd}`;
    }
    return cmds;
  };
  const renderList = () => {
    const list = $("#prep_list");
    if(!list) return;
    list.textContent = "";
    refreshCli();
    if(!queue.length){
      const empty = document.createElement("div");
      empty.className = "prep_stat";
      empty.textContent = "Drop photos or videos above. DayPrep detects format compatibility automatically and helps convert or download safe ffmpeg commands.";
      list.append(empty);
      return;
    }
    for(const item of queue){
      const row = document.createElement("div");
      row.className = "prep_item";
      const meta = document.createElement("div");
      meta.className = "prep_meta";
      const nm = document.createElement("div");
      nm.className = "prep_name";
      nm.textContent = `${item.name} (${Math.max(1, Math.round((item.size || 0) / 1024))} KB)`;
      const st = document.createElement("div");
      st.className = "prep_stat";
      st.textContent = item.status;
      meta.append(nm, st);
      const acts = document.createElement("div");
      acts.className = "prep_row";
      const convBtn = document.createElement("button");
      convBtn.type = "button";
      convBtn.className = "prep_pri";
      convBtn.textContent = item.busy ? "Converting…" : (item.converted ? "Re-Convert" : "Convert in Browser");
      convBtn.disabled = !!item.busy;
      convBtn.onclick = async () => {
        item.busy = true;
        renderList();
        const tgt = $("#prep_target")?.value || "webp";
        const maxDim = Number($("#prep_maxdim")?.value) || 1280;
        const maxSec = Number($("#prep_maxsec")?.value) || 8;
        try{
          if(tgt === "mp4") throw new Error("Browsers cannot encode H.264 MP4 reliably; choose WebM / GIF / WebP or use the ffmpeg command below");
          const isVidInput = item.sniffed?.startsWith?.("video/") || /\.(mp4|m4v|webm|mov|mkv|avi|ogv)$/i.test(item.name);
          const out = isVidInput
            ? await photoPrepConvertVideo(item.file, { target:tgt, maxDim, maxSec })
            : await photoPrepConvertImage(item.file, { target:tgt === "webm" ? "webp" : tgt, maxDim });
          item.converted = out;
          item.status = `Ready: ${out.name} (${out.width}×${out.height}, ${Math.max(1, Math.round(out.blob.size / 1024))} KB)`;
          setMsg(`Converted ${item.name} -> ${out.name}`, false);
        }catch(err){
          item.status = err?.message || "Use desktop command below for this format";
          setMsg(item.status, true);
        } finally {
          item.busy = false;
          renderList();
        }
      };
      acts.append(convBtn);
      const addTarget = item.converted?.file || (item.directOk ? item.file : null);
      if(addTarget){
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.textContent = "Add to Scrapbook";
        addBtn.onclick = async () => {
          const res = await photoAdd([addTarget]);
          if(res?.ok) setMsg(`Added ${addTarget.name} to Scrapbook`, false);
        };
        acts.append(addBtn);
      }
      if(item.converted?.blob){
        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.textContent = "Download";
        dlBtn.onclick = () => {
          const u = URL.createObjectURL(item.converted.blob);
          const a = document.createElement("a");
          a.href = u; a.download = item.converted.name;
          document.body?.appendChild?.(a); a.click?.(); a.remove?.();
          setTimeout(() => { try{ URL.revokeObjectURL(u); }catch{} }, 1500);
        };
        acts.append(dlBtn);
      }
      row.append(meta, acts);
      list.append(row);
    }
  };
  const inspectFiles = async fileList => {
    for(const f of [...(fileList || [])].slice(0, 12)){
      const head = f.size >= 4 ? new Uint8Array(await f.slice(0, 64).arrayBuffer()) : new Uint8Array(0);
      const sniffed = photoSniffMime(head);
      const declared = photoNormalizeMime(f.type || "");
      const directOk = !!(sniffed && !PHOTO_BLOCKED_RE.test(f.name) && f.size <= PHOTO_LIMITS.maxFileBytes);
      let status = directOk
        ? `Compatible (${sniffed}) — can add directly or re-encode smaller`
        : (sniffed ? `Needs resize (${Math.round((f.size || 0) / (1024 * 1024))} MB)` : `Needs conversion (${declared || f.name.split(".").pop()?.toUpperCase() || "unknown"} not supported natively)`);
      queue.unshift({ file:f, name:f.name || "file", size:f.size || 0, sniffed:sniffed || declared || "", directOk, status, converted:null, busy:false });
    }
    if(queue.some(it => !it.directOk) && $("#prep_cli_card")) $("#prep_cli_card").open = true;
    renderList();
  };
  if(Array.isArray(opts.files) && opts.files.length) inspectFiles(opts.files);

  $("#prep_back").onclick = () => photoStudioOpen();
  $("#prep_pick").onclick = () => $("#prep_file")?.click();
  $("#prep_clr").onclick = () => { queue.length = 0; renderList(); setMsg("", false); };
  $("#prep_target").onchange = () => refreshCli();
  $("#prep_file").onchange = e => { if(e.target?.files?.length) inspectFiles(e.target.files); e.target.value = ""; };
  const drop = $("#prep_drop");
  if(drop){
    drop.onclick = () => $("#prep_file")?.click();
    drop.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault?.(); $("#prep_file")?.click(); } };
    drop.addEventListener?.("dragover", e => { e.preventDefault?.(); e.stopPropagation?.(); drop.classList?.add?.("drag"); });
    drop.addEventListener?.("dragleave", () => drop.classList?.remove?.("drag"));
    drop.addEventListener?.("drop", async e => {
      e.preventDefault?.(); e.stopPropagation?.();
      drop.classList?.remove?.("drag");
      const dropped = typeof mugenReadDropItems === "function" ? await mugenReadDropItems(e.dataTransfer) : [...(e.dataTransfer?.files || [])];
      if(dropped.length) inspectFiles(dropped);
    });
  }
  $("#prep_copy_cmd").onclick = async () => {
    const cmds = refreshCli();
    try{ await navigator.clipboard?.writeText?.(cmds.ffmpegCmd); setMsg("Copied ffmpeg command to clipboard", false); }
    catch{ setMsg("Select command text above to copy manually", true); }
  };
  $("#prep_dl_sh").onclick = () => {
    const cmds = refreshCli();
    const blob = new Blob([cmds.scriptText], { type:"text/x-shellscript" });
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u; a.download = "dayamp-prep.sh";
    document.body?.appendChild?.(a); a.click?.(); a.remove?.();
    setTimeout(() => { try{ URL.revokeObjectURL(u); }catch{} }, 1500);
    setMsg("Downloaded dayamp-prep.sh", false);
  };
  $("#cl").onclick = () => { if(typeof closeSetupModal === "function") closeSetupModal(); else { resetBonusCleanup(null); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); } };
  renderList();
  $("#setup").classList.add("show");
}

const SONGKIT_INDEX_KEY = "songkit:index";
const SONGKIT_PREFIX = "songkit:";
const SONGKIT_FALLBACK_HOSTS = new Set(["usdb.animux.de", "ultrastar-es.org", "stepmaniaonline.net", "search.stepmaniaonline.net", "zenius-i-vanisher.com", "etternaonline.com"]);
let songKitTrackSeq = 0;

function songKitSanitizeUri(uri){
  const s = typeof uri === "string" ? uri.trim() : "";
  if(!s || s.length > 240 || s === "__proto__" || s === "constructor" || s === "prototype") return "";
  return s;
}
function songKitValidateChartUrl(rawUrl){
  const s = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if(!s || s.length > 500) return null;
  let u;
  try{ u = new URL(s); }catch{ return null; }
  if(u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const allowMap = typeof OIC_HOSTS === "object" && OIC_HOSTS ? OIC_HOSTS : null;
  const allowedSite = (allowMap && Object.hasOwn(allowMap, host)) ? allowMap[host]
    : (SONGKIT_FALLBACK_HOSTS.has(host) ? host : "");
  if(!allowedSite) return null;
  const kind = (host.includes("usdb") || host.includes("ultrastar")) ? "ultrastar" : host.includes("etterna") ? "etterna" : "stepmania";
  return { url:u.href, site:allowedSite, kind };
}
function songKitSanitize(raw, uriOverride){
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const uri = songKitSanitizeUri(uriOverride || src.uri);
  if(!uri) return null;
  const cleanStr = (v, max) => typeof v === "string" ? v.replace(/[\r\n\t]+/g, " ").trim().slice(0, max) : "";
  const bookIdRaw = cleanStr(src.bookId, 64);
  const cardIdx = Number.isInteger(src.cardIdx) && src.cardIdx >= 0 && src.cardIdx < PHOTO_LIMITS.maxPhotosPerBook ? src.cardIdx : -1;
  return {
    uri,
    title: cleanStr(src.title, 120),
    artist: cleanStr(src.artist, 120),
    bookId: (bookIdRaw && bookIdRaw !== "__proto__" && bookIdRaw !== "constructor") ? bookIdRaw : "",
    cardIdx,
    autoApply: !!src.autoApply,
    milkPreset: cleanStr(src.milkPreset, 120),
    mugenStage: cleanStr(src.mugenStage, 120),
    note: typeof src.note === "string" ? src.note.replace(/\s+/g, " ").trim().slice(0, 240) : "",
    updatedAt: Number.isFinite(src.updatedAt) ? src.updatedAt : Date.now()
  };
}
async function songKitListIndex(){
  const raw = await kvDb("get", SONGKIT_INDEX_KEY);
  if(!Array.isArray(raw)) return [];
  return raw.filter(x => x && typeof x === "object" && songKitSanitizeUri(x.uri)).slice(0, 500);
}
async function songKitInspect(uri){
  const cleanUri = songKitSanitizeUri(uri);
  if(!cleanUri) return { uri:"", kit:null, sim:null, sing:null, oic:null };
  const [kitRaw, simRec, singRec, oicRec] = await Promise.all([
    kvDb("get", SONGKIT_PREFIX + cleanUri).catch(() => null),
    kvDb("get", "sim:" + cleanUri).catch(() => null),
    kvDb("get", "sing:" + cleanUri).catch(() => null),
    kvDb("get", "oic:" + cleanUri).catch(() => null)
  ]);
  return {
    uri: cleanUri,
    kit: kitRaw ? songKitSanitize(kitRaw, cleanUri) : null,
    sim: simRec || null,
    sing: singRec || null,
    oic: oicRec || null
  };
}
async function songKitSave(uri, patch, metaTrack){
  const cleanUri = songKitSanitizeUri(uri);
  if(!cleanUri) throw new Error("Valid track URI required");
  const prevRaw = await kvDb("get", SONGKIT_PREFIX + cleanUri).catch(() => null);
  const next = songKitSanitize({
    ...(prevRaw || {}),
    ...(patch || {}),
    ...(metaTrack?.name && !patch?.title ? { title:metaTrack.name } : {}),
    ...(metaTrack?.artists && !patch?.artist ? { artist:metaTrack.artists } : {}),
    updatedAt: Date.now()
  }, cleanUri);
  if(await kvDb("put", SONGKIT_PREFIX + cleanUri, next) === false) throw new Error("Browser storage quota full");
  const curIdx = await songKitListIndex();
  const [hasSm, hasSing, hasOic] = await Promise.all([
    kvDb("get", "sim:" + cleanUri).then(Boolean).catch(() => false),
    kvDb("get", "sing:" + cleanUri).then(Boolean).catch(() => false),
    kvDb("get", "oic:" + cleanUri).then(r => !!(r?.links?.length)).catch(() => false)
  ]);
  const entry = {
    uri: cleanUri,
    title: next.title,
    artist: next.artist,
    bookId: next.bookId,
    hasSm,
    hasSing,
    hasOic,
    updatedAt: next.updatedAt
  };
  const nextIdx = [entry, ...curIdx.filter(x => x.uri !== cleanUri)].slice(0, 500);
  if(await kvDb("put", SONGKIT_INDEX_KEY, nextIdx) === false) throw new Error("Failed updating Song Kit index");
  return { uri:cleanUri, kit:next, index:nextIdx };
}
async function songKitClear(uri){
  const cleanUri = songKitSanitizeUri(uri);
  if(!cleanUri) return false;
  await kvDb("del", SONGKIT_PREFIX + cleanUri);
  const curIdx = await songKitListIndex();
  if(await kvDb("put", SONGKIT_INDEX_KEY, curIdx.filter(x => x.uri !== cleanUri)) === false) throw new Error("Failed updating Song Kit index");
  return true;
}
async function songKitApplyState(kit, checkSeq){
  if(!kit || typeof kit !== "object") return false;
  if(kit.bookId){
    await photoLoad();
    if(checkSeq !== undefined && checkSeq !== songKitTrackSeq) return false;
    const bookExists = kit.bookId === PHOTO_DEFAULT_BOOK_ID || ph.books.some(b => b.id === kit.bookId);
    if(bookExists){
      if(ph.bookId !== kit.bookId) await photoUseBook(kit.bookId).catch(() => {});
      if(checkSeq !== undefined && checkSeq !== songKitTrackSeq) return false;
      if(kit.cardIdx >= 0 && kit.cardIdx < ph.urls.length) photoShow(0, { exactIndex:kit.cardIdx });
    }
  }
  if(kit.mugenStage && (!mgb.on || mgb.name !== kit.mugenStage) && typeof bgUse === "function"){
    await bgUse("mugen", kit.mugenStage).catch(() => {});
  }
  if(checkSeq !== undefined && checkSeq !== songKitTrackSeq) return false;
  if(kit.milkPreset && typeof setPresetByName === "function"){
    setPresetByName(kit.milkPreset, 2.0);
  }
  return true;
}
async function songKitOnTrackChange(trackArg){
  const tr = trackArg || (typeof S === "object" ? S.track : null);
  const cleanUri = songKitSanitizeUri(tr?.uri);
  if(!cleanUri) return false;
  const seq = ++songKitTrackSeq;
  const rec = await kvDb("get", SONGKIT_PREFIX + cleanUri).catch(() => null);
  if(seq !== songKitTrackSeq || !rec) return false;
  const kit = songKitSanitize(rec, cleanUri);
  if(!kit || !kit.autoApply) return false;
  return songKitApplyState(kit, seq);
}
async function songKitExportJson(uri){
  const cleanUri = songKitSanitizeUri(uri);
  const uris = cleanUri ? [cleanUri] : (await songKitListIndex()).map(x => x.uri);
  const kits = [];
  for(const u of uris){
    const ins = await songKitInspect(u);
    if(!ins.kit && !ins.sim && !ins.sing && !ins.oic) continue;
    kits.push({
      uri: u,
      title: ins.kit?.title || ins.sim?.title || ins.sing?.c?.title || "",
      artist: ins.kit?.artist || ins.sim?.artist || ins.sing?.c?.artist || "",
      bookId: ins.kit?.bookId || "",
      cardIdx: ins.kit?.cardIdx ?? -1,
      autoApply: !!ins.kit?.autoApply,
      milkPreset: ins.kit?.milkPreset || "",
      mugenStage: ins.kit?.mugenStage || "",
      note: ins.kit?.note || "",
      hasSm: !!ins.sim,
      hasSing: !!ins.sing,
      oicLinks: Array.isArray(ins.oic?.links) ? ins.oic.links.slice(0, 20).map(l => ({ site:l.site, url:l.url, kind:l.kind })) : []
    });
  }
  return { app:"DayAmp", format:"songkit", version:1, exportedAt:new Date().toISOString(), kits };
}
async function songKitImportJson(rawTextOrObj, targetUri){
  let data = rawTextOrObj;
  if(typeof rawTextOrObj === "string"){
    if(rawTextOrObj.length > 2 * 1024 * 1024) throw new Error("Song Kit JSON exceeds 2 MB cap");
    data = JSON.parse(rawTextOrObj);
  }
  if(!data || typeof data !== "object" || Array.isArray(data) || data.format !== "songkit" || !Array.isArray(data.kits)){
    throw new Error("Invalid DayAmp Song Kit JSON format");
  }
  let imported = 0;
  for(const item of data.kits.slice(0, 100)){
    if(!item || typeof item !== "object" || Array.isArray(item)) continue;
    if(Object.prototype.hasOwnProperty.call(item, "__proto__") || Object.prototype.hasOwnProperty.call(item, "constructor")) continue;
    const uri = songKitSanitizeUri(item.uri || targetUri);
    if(!uri) continue;
    await songKitSave(uri, item, { name:item.title, artists:item.artist });
    if(Array.isArray(item.oicLinks)){
      const validLinks = [];
      for(const lnk of item.oicLinks.slice(0, 20)){
        const checked = songKitValidateChartUrl(lnk?.url);
        if(checked) validLinks.push(checked);
      }
      if(validLinks.length){
        const prev = await kvDb("get", "oic:" + uri).catch(() => null);
        const merged = [...validLinks, ...(Array.isArray(prev?.links) ? prev.links.filter(p => !validLinks.some(v => v.url === p.url)) : [])].slice(0, 20);
        await kvDb("put", "oic:" + uri, { links:merged });
        const oicIdx = typeof oicIndex === "function" ? await oicIndex() : { uris:[], urls:[] };
        await kvDb("put", "oicx", {
          uris: [...new Set([uri, ...(oicIdx.uris || [])])],
          urls: [...new Set([...merged.map(x => x.url), ...(oicIdx.urls || [])])].slice(-10000)
        });
      }
    }
    imported++;
  }
  if(typeof oicTrack === "function") oicTrack();
  return { ok:true, imported };
}
async function songKitHandleFiles(fileList, uri, metaTrack){
  const files = [...(fileList || [])];
  if(!files.length) return { ok:false, msg:"No files provided" };
  const targetUri = songKitSanitizeUri(uri || (typeof S === "object" ? S.track?.uri : ""));
  const mediaFiles = [];
  const results = [];
  for(const f of files){
    const name = f.name || "";
    if(/\.(sm|ssc)$/i.test(name)){
      if(!targetUri){ results.push("Play/select a track before linking " + name); continue; }
      if(f.size > 3e6){ results.push(name + " exceeds 3 MB simfile cap"); continue; }
      if(typeof simParse !== "function"){ results.push("StepMania parser unavailable"); continue; }
      try{
        const d = simParse(await f.text());
        await kvDb("put", "sim:" + targetUri, d);
        if(typeof S === "object" && S.track?.uri === targetUri && typeof simLoadFor === "function") await simLoadFor(targetUri);
        await songKitSave(targetUri, {}, metaTrack);
        results.push("Linked StepMania chart: " + (d.title || name));
      }catch(e){
        results.push("Simfile not loaded (" + name + "): " + (e?.message || "parse error"));
      }
    } else if(/\.txt$/i.test(name)){
      if(!targetUri){ results.push("Play/select a track before linking " + name); continue; }
      if(typeof SING_MAX_BYTES === "number" && f.size > SING_MAX_BYTES){ results.push(name + " is too large for an UltraStar chart"); continue; }
      if(typeof singParse !== "function"){ results.push("UltraStar parser unavailable"); continue; }
      const c = singParse(await f.text());
      if(!c){ results.push("Could not parse UltraStar chart: " + name); continue; }
      await kvDb("put", "sing:" + targetUri, { c, off:0 });
      if(typeof S === "object" && S.track?.uri === targetUri && typeof singFor === "function") await singFor();
      if(typeof singChip === "function") singChip();
      await songKitSave(targetUri, {}, metaTrack);
      results.push("Linked UltraStar lyrics: " + (c.title || name));
    } else if(/\.json$/i.test(name)){
      const txt = await f.text();
      let parsed = null;
      try{ parsed = JSON.parse(txt); }catch{}
      if(parsed?.format === "songkit"){
        const imp = await songKitImportJson(parsed, targetUri);
        results.push(`Imported ${imp.imported} Song Kit entry`);
      } else if(typeof oicFile === "function"){
        await oicFile(f);
        results.push("Opened Online Chart JSON importer");
      }
    } else {
      mediaFiles.push(f);
    }
  }
  if(mediaFiles.length){
    const res = await photoAdd(mediaFiles);
    if(res?.ok && targetUri){
      await songKitSave(targetUri, { bookId:ph.bookId || PHOTO_DEFAULT_BOOK_ID, cardIdx:Math.max(0, ph.i) }, metaTrack);
      results.push(`Added ${res.added} memory item(s) & bound to Song Kit`);
    } else if(!res?.ok){
      results.push(res?.rejectedReasons?.[0] || "Incompatible media — use DayPrep Convert Media");
    }
  }
  return { ok:true, summary:results.join(" · ") || "Done" };
}
async function songKitOpen(targetUri, metaOpts = {}){
  if(typeof document === "undefined") return;
  resetBonusCleanup(null);
  await photoLoad().catch(() => {});
  const curTrack = typeof S === "object" ? S.track : null;
  let activeUri = songKitSanitizeUri(targetUri || curTrack?.uri || "");
  let activeMeta = {
    name: metaOpts.name || (activeUri && curTrack?.uri === activeUri ? curTrack.name : "") || "",
    artists: metaOpts.artists || (activeUri && curTrack?.uri === activeUri ? curTrack.artists : "") || ""
  };
  if(!activeUri){
    const idx = await songKitListIndex();
    if(idx.length){ activeUri = idx[0].uri; activeMeta = { name:idx[0].title, artists:idx[0].artist }; }
  }

  $("#setup .h").textContent = "DayKit · Song Kit";
  $("#setupBody").innerHTML = `<div id="sk_wrap">
    <div class="sk_card">
      <div class="sk_row sk_hd">
        <div>
          <div class="sk_title" id="sk_track_title">No track selected</div>
          <div class="sk_sub" id="sk_track_sub">Play any song in DayAmp or pick a linked kit below</div>
        </div>
        <div class="sk_pills" id="sk_badges"></div>
      </div>
      <div class="sk_row" style="margin-top:7px">
        <button type="button" id="sk_use_playing">Use Playing Track</button>
        <button type="button" id="sk_launch_stp">Open DayMania Steps</button>
        <button type="button" id="sk_launch_sng">Open Sing Stage</button>
        <button type="button" id="sk_launch_band">DayBand Co-op</button>
        <button type="button" id="sk_open_scrap">Scrapbook Studio</button>
        <button type="button" id="sk_apply_viz">Apply Visual</button>
        <button type="button" id="sk_jcard" class="sk_pri">Export J-Card</button>
      </div>
    </div>
    <div id="sk_drop" role="button" tabindex="0">Drop <b>.sm / .ssc</b> (StepMania), <b>.txt</b> (UltraStar), <b>.json</b> (Song Kit / Online Charts), or Scrapbook media here to link to this track</div>
    <input id="sk_file_in" type="file" multiple hidden accept=".sm,.ssc,.txt,.json,image/*,video/mp4,video/webm,video/quicktime">
    <div class="sk_card">
      <div class="sk_row" style="justify-content:space-between">
        <span class="sk_lbl">Rhythm &amp; Lyrics</span>
        <span class="sk_row">
          <button type="button" id="sk_pick_sm">Attach .sm/.ssc…</button>
          <button type="button" id="sk_un_sm">Unlink SM</button>
          <button type="button" id="sk_pick_txt">Attach UltraStar .txt…</button>
          <button type="button" id="sk_un_txt">Unlink UltraStar</button>
        </span>
      </div>
      <div class="sk_row" style="margin-top:6px">
        <span class="sk_lbl">Online Chart URL</span>
        <input id="sk_oic_url" placeholder="https://zenius-i-vanisher.com/... or https://usdb.animux.de/..." autocomplete="off">
        <button type="button" id="sk_oic_add">Add Link</button>
      </div>
      <div class="sk_links" id="sk_oic_list"></div>
    </div>
    <div class="sk_card">
      <div class="sk_row">
        <span class="sk_lbl">Scrapbook Book</span>
        <select id="sk_book_sel"></select>
        <input id="sk_card_idx" type="number" min="-1" max="119" step="1" value="-1" title="Card index (-1 = any)" style="flex:0 1 82px">
        <button type="button" id="sk_bind_cur">Bind Current Photo</button>
      </div>
      <div class="sk_row" style="margin-top:6px">
        <span class="sk_lbl">J-Card Liner Note</span>
        <input id="sk_note" maxlength="240" placeholder="Short memory or J-Card note printed on back panel..." autocomplete="off">
      </div>
      <div class="sk_row" style="margin-top:6px">
        <span class="sk_lbl">MilkDrop Preset</span>
        <select id="sk_milk_sel"></select>
        <button type="button" id="sk_use_milk">Current Preset</button>
      </div>
      <div class="sk_row" style="margin-top:6px">
        <span class="sk_lbl">M.U.G.E.N. Stage</span>
        <select id="sk_mugen_sel"></select>
        <label style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap"><input type="checkbox" id="sk_auto"> Auto-apply on track change</label>
        <button type="button" id="sk_save" class="sk_pri">Save Kit</button>
      </div>
    </div>
    <div class="sk_card">
      <div class="sk_row" style="justify-content:space-between">
        <span class="sk_lbl">Linked Track Kits</span>
        <span class="sk_row">
          <button type="button" id="sk_export_all">Export Kit JSON</button>
          <button type="button" id="sk_import_btn">Import Kit JSON…</button>
          <button type="button" id="sk_clear">Unlink Kit</button>
        </span>
      </div>
      <div class="sk_links" id="sk_index"></div>
    </div>
    <div id="sk_msg" aria-live="polite"></div>
    <div style="text-align:right"><button id="cl" type="button">Close</button></div>
  </div>`;

  const setMsg = (txt, err) => {
    const m = $("#sk_msg");
    if(!m) return;
    m.textContent = txt || "";
    m.classList?.toggle?.("err", !!err);
  };
  const render = async () => {
    const state = activeUri ? await songKitInspect(activeUri) : { uri:"", kit:null, sim:null, sing:null, oic:null };
    const idxList = await songKitListIndex();
    const tName = state.kit?.title || activeMeta.name || state.sim?.title || state.sing?.c?.title || (activeUri ? "Untitled Track" : "No Track Playing");
    const tArtist = state.kit?.artist || activeMeta.artists || state.sim?.artist || state.sing?.c?.artist || "";
    if($("#sk_track_title")) $("#sk_track_title").textContent = tArtist ? `${tName} — ${tArtist}` : tName;
    if($("#sk_track_sub")) $("#sk_track_sub").textContent = activeUri || "Play a song or pick one of your linked kits below";

    const badgesBox = $("#sk_badges");
    if(badgesBox){
      badgesBox.textContent = "";
      for(const [lbl, on] of [
        ["StepMania", !!state.sim],
        ["UltraStar", !!state.sing],
        ["Online (" + (state.oic?.links?.length || 0) + ")", !!(state.oic?.links?.length)],
        ["Memory", !!state.kit?.bookId],
        ["Visuals", !!(state.kit?.milkPreset || state.kit?.mugenStage)]
      ]){
        const sp = document.createElement("span");
        sp.className = "sk_pill" + (on ? " on" : "");
        sp.textContent = lbl;
        badgesBox.append(sp);
      }
    }
    const bookSel = $("#sk_book_sel");
    if(bookSel){
      bookSel.textContent = "";
      for(const optDef of [
        ["", "(No Scrapbook linked)"],
        [PHOTO_DEFAULT_BOOK_ID, "Current Roll"],
        ...ph.books.map(b => [b.id, `${b.name} (${b.count})`])
      ]){
        const o = document.createElement("option");
        o.value = optDef[0]; o.textContent = optDef[1];
        bookSel.append(o);
      }
      bookSel.value = state.kit?.bookId || "";
    }
    if($("#sk_card_idx")) $("#sk_card_idx").value = String(state.kit?.cardIdx ?? -1);
    if($("#sk_note")) $("#sk_note").value = state.kit?.note || "";
    if($("#sk_auto")) $("#sk_auto").checked = !!state.kit?.autoApply;

    const milkSel = $("#sk_milk_sel");
    if(milkSel){
      milkSel.textContent = "";
      const noneOpt = document.createElement("option");
      noneOpt.value = ""; noneOpt.textContent = "(Keep current MilkDrop preset)";
      milkSel.append(noneOpt);
      const candNames = Array.isArray(presetNames) ? presetNames.slice(0, 80) : [];
      if(state.kit?.milkPreset && !candNames.includes(state.kit.milkPreset)) candNames.unshift(state.kit.milkPreset);
      for(const pName of candNames){
        const o = document.createElement("option");
        o.value = pName; o.textContent = pName;
        milkSel.append(o);
      }
      milkSel.value = state.kit?.milkPreset || "";
    }
    const mugSel = $("#sk_mugen_sel");
    if(mugSel){
      mugSel.textContent = "";
      const noneOpt = document.createElement("option");
      noneOpt.value = ""; noneOpt.textContent = "(None)";
      mugSel.append(noneOpt);
      const stages = [
        ...(Array.isArray(MUGEN_DEMO_STAGES) ? MUGEN_DEMO_STAGES.map(d => ["demo:" + d.id, "Demo: " + d.name]) : []),
        ...(Array.isArray(mgb?.list) ? mgb.list.map(n => [n, "Stage: " + n]) : [])
      ];
      if(state.kit?.mugenStage && !stages.some(s => s[0] === state.kit.mugenStage)) stages.push([state.kit.mugenStage, state.kit.mugenStage]);
      for(const [val, lbl] of stages){
        const o = document.createElement("option");
        o.value = val; o.textContent = lbl;
        mugSel.append(o);
      }
      mugSel.value = state.kit?.mugenStage || "";
    }

    const oicList = $("#sk_oic_list");
    if(oicList){
      oicList.textContent = "";
      const links = Array.isArray(state.oic?.links) ? state.oic.links : [];
      for(const lnk of links){
        const row = document.createElement("div");
        row.className = "sk_link_row";
        const a = document.createElement("a");
        a.href = lnk.url; a.target = "_blank"; a.rel = "noopener noreferrer";
        a.textContent = `[${lnk.site || lnk.kind || "Link"}] ${lnk.url}`;
        const del = document.createElement("button");
        del.type = "button"; del.textContent = "×";
        del.onclick = async () => {
          const rest = links.filter(x => x.url !== lnk.url);
          if(rest.length) await kvDb("put", "oic:" + activeUri, { links:rest });
          else await kvDb("del", "oic:" + activeUri);
          if(typeof oicTrack === "function") oicTrack();
          await render();
        };
        row.append(a, del);
        oicList.append(row);
      }
    }
    const idxBox = $("#sk_index");
    if(idxBox){
      idxBox.textContent = "";
      if(!idxList.length){
        const emp = document.createElement("div");
        emp.className = "sk_sub";
        emp.textContent = "No linked track kits saved yet.";
        idxBox.append(emp);
      } else {
        for(const item of idxList.slice(0, 20)){
          const row = document.createElement("div");
          row.className = "sk_link_row";
          const selBtn = document.createElement("button");
          selBtn.type = "button";
          selBtn.style.flex = "1";
          selBtn.style.textAlign = "left";
          selBtn.className = item.uri === activeUri ? "on" : "";
          const tags = [item.hasSm ? "SM" : "", item.hasSing ? "SING" : "", item.bookId ? "MEM" : ""].filter(Boolean).join("/");
          selBtn.textContent = `${item.title || item.uri}${item.artist ? " — " + item.artist : ""}${tags ? " [" + tags + "]" : ""}`;
          selBtn.onclick = async () => { activeUri = item.uri; activeMeta = { name:item.title, artists:item.artist }; await render(); };
          row.append(selBtn);
          idxBox.append(row);
        }
      }
    }
  };

  $("#sk_use_playing").onclick = async () => {
    const t = typeof S === "object" ? S.track : null;
    if(!t?.uri) return setMsg("No track is currently playing", true);
    activeUri = t.uri; activeMeta = { name:t.name, artists:t.artists };
    await render();
    setMsg("Switched to active track", false);
  };
  const closeKit = () => { if(typeof closeSetupModal === "function") closeSetupModal(); else { resetBonusCleanup(null); $("#setupBody").innerHTML = ""; $("#setup").classList.remove("show"); } };
  $("#sk_launch_stp").onclick = () => {
    closeKit();
    if(typeof showWindow === "function") showWindow("stp", true);
    else $("#stp")?.classList?.add?.("show");
  };
  $("#sk_launch_sng").onclick = () => {
    closeKit();
    if(typeof showWindow === "function") showWindow("sng", true);
    else $("#sng")?.classList?.add?.("show");
  };
  if($("#sk_launch_band")) $("#sk_launch_band").onclick = () => {
    closeKit();
    if(typeof setDayBand === "function") setDayBand(true);
  };
  $("#sk_open_scrap").onclick = () => photoStudioOpen();
  if($("#sk_apply_viz")) $("#sk_apply_viz").onclick = async () => {
    const applied = await songKitApplyState({
      bookId: $("#sk_book_sel")?.value || "",
      cardIdx: Math.trunc(Number($("#sk_card_idx")?.value ?? -1)),
      milkPreset: $("#sk_milk_sel")?.value || "",
      mugenStage: $("#sk_mugen_sel")?.value || ""
    });
    setMsg(applied ? "Applied Song Kit visual settings" : "Select a Scrapbook, M.U.G.E.N. Stage, or MilkDrop Preset first", !applied);
  };
  $("#sk_jcard").onclick = async () => {
    try{
      const res = await photoDownloadPoster({ format:"jcard" });
      setMsg(`Exported Cassette J-Card (${res.width}×${res.height})`, false);
    }catch(e){ setMsg(e?.message || "J-Card export failed", true); }
  };
  $("#sk_bind_cur").onclick = async () => {
    if(!activeUri) return setMsg("Select or play a track first", true);
    try{
      if($("#sk_book_sel")) $("#sk_book_sel").value = ph.bookId || PHOTO_DEFAULT_BOOK_ID;
      if($("#sk_card_idx")) $("#sk_card_idx").value = String(Math.max(0, ph.i));
      await songKitSave(activeUri, { bookId:ph.bookId || PHOTO_DEFAULT_BOOK_ID, cardIdx:Math.max(0, ph.i) }, activeMeta);
      await render();
      setMsg("Bound current Scrapbook photo to Song Kit", false);
    }catch(e){ setMsg(e?.message || "Could not save Song Kit", true); }
  };
  $("#sk_use_milk").onclick = () => {
    const lbl = photoMilkPresetLabel();
    if(lbl && $("#sk_milk_sel")){
      if(![...$("#sk_milk_sel").options].some(o => o.value === lbl)){
        const o = document.createElement("option"); o.value = lbl; o.textContent = lbl; $("#sk_milk_sel").append(o);
      }
      $("#sk_milk_sel").value = lbl;
    }
  };
  $("#sk_save").onclick = async () => {
    if(!activeUri) return setMsg("Play or select a track first", true);
    try{
      await songKitSave(activeUri, {
        bookId: $("#sk_book_sel")?.value || "",
        cardIdx: Math.trunc(Number($("#sk_card_idx")?.value ?? -1)),
        note: $("#sk_note")?.value || "",
        milkPreset: $("#sk_milk_sel")?.value || "",
        mugenStage: $("#sk_mugen_sel")?.value || "",
        autoApply: !!$("#sk_auto")?.checked
      }, activeMeta);
      await render();
      setMsg("Saved Song Kit", false);
    }catch(e){ setMsg(e?.message || "Could not save Song Kit", true); }
  };
  $("#sk_un_sm").onclick = async () => {
    if(!activeUri) return;
    await kvDb("del", "sim:" + activeUri);
    if(typeof S === "object" && S.track?.uri === activeUri && typeof simLoadFor === "function") await simLoadFor(activeUri);
    await render();
    setMsg("Unlinked StepMania chart", false);
  };
  $("#sk_un_txt").onclick = async () => {
    if(!activeUri) return;
    await kvDb("del", "sing:" + activeUri);
    if(typeof singChip === "function") singChip();
    await render();
    setMsg("Unlinked UltraStar lyrics", false);
  };
  $("#sk_oic_add").onclick = async () => {
    if(!activeUri) return setMsg("Select or play a track first", true);
    const checked = songKitValidateChartUrl($("#sk_oic_url")?.value || "");
    if(!checked) return setMsg("URL must be HTTP/HTTPS on an allowed chart host (USDB, UltraStar ES, StepMania Online, Zenius-I-Vanisher, Etterna Online)", true);
    try{
      if(typeof oicKeep === "function"){
        await oicKeep({ uri:activeUri, name:activeMeta.name, artists:activeMeta.artists }, checked);
      } else {
        const prev = await kvDb("get", "oic:" + activeUri).catch(() => null);
        const links = [checked, ...(Array.isArray(prev?.links) ? prev.links.filter(l => l.url !== checked.url) : [])].slice(0, 20);
        if(await kvDb("put", "oic:" + activeUri, { links }) === false) throw new Error("Browser storage quota full");
      }
      if($("#sk_oic_url")) $("#sk_oic_url").value = "";
      await songKitSave(activeUri, {}, activeMeta);
      await render();
      setMsg("Linked online chart URL", false);
    }catch(e){ setMsg(e?.message || "Could not save chart URL", true); }
  };
  const pickFile = accept => {
    const inp = Object.assign(document.createElement("input"), { type:"file", accept });
    inp.onchange = async () => {
      if(inp.files?.length){
        const r = await songKitHandleFiles(inp.files, activeUri, activeMeta);
        setMsg(r.summary, false);
        await render();
      }
    };
    inp.click();
  };
  $("#sk_pick_sm").onclick = () => pickFile(".sm,.ssc");
  $("#sk_pick_txt").onclick = () => pickFile(".txt");
  $("#sk_import_btn").onclick = () => pickFile(".json");
  $("#sk_export_all").onclick = async () => {
    const payload = await songKitExportJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type:"application/json" });
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u; a.download = "dayamp-song-kits.json";
    document.body?.appendChild?.(a); a.click?.(); a.remove?.();
    setTimeout(() => { try{ URL.revokeObjectURL(u); }catch{} }, 1500);
    setMsg(`Exported ${payload.kits.length} Song Kit entry(s)`, false);
  };
  $("#sk_clear").onclick = async () => {
    if(!activeUri) return;
    try{
      await songKitClear(activeUri);
      await render();
      setMsg("Removed Song Kit metadata for track", false);
    }catch(e){ setMsg(e?.message || "Could not unlink Song Kit", true); }
  };
  const skDrop = $("#sk_drop"), skFile = $("#sk_file_in");
  if(skDrop && skFile){
    skDrop.onclick = () => skFile.click();
    skDrop.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault?.(); skFile.click(); } };
    skFile.onchange = async () => {
      if(skFile.files?.length){
        const r = await songKitHandleFiles(skFile.files, activeUri, activeMeta);
        setMsg(r.summary, false);
        await render();
      }
      skFile.value = "";
    };
    skDrop.addEventListener?.("dragover", e => { e.preventDefault?.(); e.stopPropagation?.(); skDrop.classList?.add?.("drag"); });
    skDrop.addEventListener?.("dragleave", () => skDrop.classList?.remove?.("drag"));
    skDrop.addEventListener?.("drop", async e => {
      e.preventDefault?.(); e.stopPropagation?.();
      skDrop.classList?.remove?.("drag");
      const dropped = typeof mugenReadDropItems === "function" ? await mugenReadDropItems(e.dataTransfer) : [...(e.dataTransfer?.files || [])];
      if(dropped.length){
        const r = await songKitHandleFiles(dropped, activeUri, activeMeta);
        setMsg(r.summary, false);
        await render();
      }
    });
  }
  $("#cl").onclick = closeKit;
  await render();
  $("#setup").classList.add("show");
}
const mgFightCtrl = {
  held: new Set(),
  touch: [{ l:false, r:false, u:false, d:false, lp:false, hp:false, sp:false, grd:false }, { l:false, r:false, u:false, d:false, lp:false, hp:false, sp:false, grd:false }],
  hudKey: "",
  noiseBuf: null,
  dpadPtr: null,
  cleanup: null
};
function mgFightNoise(ctx){
  if(mgFightCtrl.noiseBuf && mgFightCtrl.noiseBuf.sampleRate === ctx.sampleRate) return mgFightCtrl.noiseBuf;
  if(typeof ctx.createBuffer !== "function") return null;
  try{
    const sr = ctx.sampleRate || 44100, len = Math.max(1024, Math.floor(sr * 0.32));
    const buf = ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    for(let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    mgFightCtrl.noiseBuf = buf;
    return buf;
  }catch{ return null; }
}
function mugenFightSynthSfx(kind){
  const mv = typeof masterVolScale === "function" ? masterVolScale() : 0.7;
  if(!mgb.sfx || mv <= 0.001) return false;
  try{
    if(typeof ac !== "object" || !ac) return false;
    if(ac.state === "suspended" && typeof ac.resume === "function") ac.resume().catch(() => {});
    if(typeof ac.createOscillator !== "function" || typeof ac.createGain !== "function") return false;
    const t0 = ac.currentTime || 0;
    const k = String(kind || "hit");
    const addTone = (type, f0, f1, dur, vol) => {
      const osc = ac.createOscillator(), gn = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, f0), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      gn.gain.setValueAtTime(Math.max(0.001, vol * mv), t0);
      gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
      osc.connect(gn); gn.connect(ac.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.01);
    };
    const addNoise = (filterType, freq, dur, vol, qVal) => {
      const buf = mgFightNoise(ac);
      if(!buf || typeof ac.createBufferSource !== "function" || typeof ac.createBiquadFilter !== "function") return;
      const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), gn = ac.createGain();
      src.buffer = buf;
      flt.type = filterType;
      flt.frequency.setValueAtTime(Math.max(60, freq), t0);
      if(qVal) flt.Q.setValueAtTime(qVal, t0);
      gn.gain.setValueAtTime(Math.max(0.001, vol * mv), t0);
      gn.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
      src.connect(flt); flt.connect(gn); gn.connect(ac.destination);
      src.start(t0); src.stop(t0 + dur + 0.01);
    };
    if(k === "whiff"){
      addNoise("highpass", 850, 0.055, 0.045, 0.8);
    }else if(k === "dash"){
      addNoise("bandpass", 520, 0.08, 0.06, 1.4);
      addTone("triangle", 280, 140, 0.065, 0.045);
    }else if(k === "land"){
      addTone("sine", 130, 48, 0.085, 0.09);
      addNoise("lowpass", 420, 0.06, 0.05, 0.7);
    }else if(k === "parry"){
      addTone("sine", 1320, 1320, 0.22, 0.12);
      addTone("triangle", 2640, 2630, 0.16, 0.07);
    }else if(k === "guardCrush"){
      addTone("sawtooth", 190, 42, 0.24, 0.16);
      addNoise("bandpass", 2800, 0.14, 0.14, 1.3);
      addNoise("bandpass", 1300, 0.18, 0.11, 0.9);
    }else if(k === "guard"){
      addTone("triangle", 400, 170, 0.08, 0.095);
      addNoise("bandpass", 1100, 0.045, 0.055, 1.6);
    }else if(k === "proj"){
      addTone("sawtooth", 680, 260, 0.14, 0.08);
      addNoise("bandpass", 1600, 0.11, 0.05, 1.8);
    }else if(k === "superFlash"){
      addTone("sawtooth", 330, 660, 0.24, 0.10);
      addTone("triangle", 495, 990, 0.24, 0.075);
      addTone("sine", 140, 52, 0.22, 0.12);
    }else if(k === "super"){
      addTone("sawtooth", 320, 88, 0.16, 0.13);
      addNoise("bandpass", 1500, 0.12, 0.08, 1.2);
    }else if(k === "counter"){
      addTone("sawtooth", 640, 240, 0.13, 0.11);
      addTone("square", 175, 52, 0.14, 0.14);
      addNoise("bandpass", 1650, 0.09, 0.11, 1.0);
    }else if(k === "heavy"){
      addTone("square", 180, 54, 0.12, 0.14);
      addTone("sine", 110, 40, 0.13, 0.12);
      addNoise("bandpass", 1450, 0.075, 0.095, 1.1);
    }else if(k === "ko"){
      addTone("sawtooth", 290, 42, 0.30, 0.16);
      addTone("sine", 110, 36, 0.32, 0.15);
      addNoise("lowpass", 900, 0.22, 0.12, 0.8);
    }else if(k === "cursor"){
      addTone("triangle", 760, 960, 0.045, 0.06);
    }else if(k === "confirm" || k === "select"){
      addTone("triangle", 520, 1040, 0.11, 0.085);
      addTone("sine", 780, 1320, 0.09, 0.06);
    }else if(k === "cancel"){
      addTone("triangle", 420, 210, 0.075, 0.07);
    }else if(k === "comboHype"){
      addTone("triangle", 587, 880, 0.14, 0.06);
      addTone("sine", 880, 1175, 0.16, 0.05);
      addNoise("bandpass", 1800, 0.15, 0.04, 1.1);
    }else if(k === "upsetSwell"){
      addTone("sawtooth", 392, 784, 0.22, 0.08);
      addTone("triangle", 587, 1175, 0.26, 0.07);
      addNoise("bandpass", 1400, 0.28, 0.09, 0.8);
    }else{
      addTone("square", 245, 86, 0.09, 0.12);
      addNoise("bandpass", 1900, 0.055, 0.075, 1.2);
    }
    return true;
  }catch{ return false; }
}
function mugenFightPollInputs(){
  if(!mgb.fightOn || !mgb.lib?.fightSetInput) return;
  const stCur = mgb.lib?.fightState?.();
  if((stCur?.comboLab?.active && stCur.comboLab.mode === "demo") || mgb.fightMode === "exhibition") return;
  const H = mgFightCtrl.held, t0 = mgFightCtrl.touch[0], t1 = mgFightCtrl.touch[1];
  const is2p = mgb.fightMode === "2p";
  const p0 = {
    l: t0.l || H.has("KeyA") || (!is2p && H.has("ArrowLeft")),
    r: t0.r || H.has("KeyD") || (!is2p && H.has("ArrowRight")),
    u: t0.u || H.has("KeyW") || (!is2p && H.has("ArrowUp")),
    d: t0.d || H.has("KeyS") || (!is2p && H.has("ArrowDown")),
    lp: t0.lp || H.has("KeyJ") || (!is2p && H.has("KeyZ")),
    hp: t0.hp || H.has("KeyK") || (!is2p && H.has("KeyX")),
    sp: t0.sp || H.has("KeyL") || (!is2p && (H.has("KeyC") || H.has("Space"))),
    grd: t0.grd || H.has("KeyU") || H.has("ShiftLeft") || (!is2p && H.has("ShiftRight")),
    tnt: !!t0.tnt || H.has("KeyT")
  };
  const p1 = {
    l: t1.l || (is2p && H.has("ArrowLeft")),
    r: t1.r || (is2p && H.has("ArrowRight")),
    u: t1.u || (is2p && H.has("ArrowUp")),
    d: t1.d || (is2p && H.has("ArrowDown")),
    lp: t1.lp || (is2p && (H.has("Comma") || H.has("Numpad1"))),
    hp: t1.hp || (is2p && (H.has("Period") || H.has("Numpad2"))),
    sp: t1.sp || (is2p && (H.has("Slash") || H.has("Numpad3"))),
    grd: t1.grd || (is2p && (H.has("ShiftRight") || H.has("Numpad0"))),
    tnt: !!t1.tnt
  };
  if(typeof navigator !== "undefined" && typeof navigator.getGamepads === "function"){
    try{
      const gp = [...(navigator.getGamepads() || [])].find(g => g && g.connected);
      if(gp){
        const ax0 = gp.axes?.[0] || 0, ax1 = gp.axes?.[1] || 0, b = gp.buttons || [];
        if(ax0 < -0.45 || b[14]?.pressed) p0.l = true;
        if(ax0 > 0.45 || b[15]?.pressed) p0.r = true;
        if(ax1 < -0.5 || b[12]?.pressed) p0.u = true;
        if(ax1 > 0.45 || b[13]?.pressed) p0.d = true;
        if(b[0]?.pressed || b[2]?.pressed) p0.lp = true;
        if(b[1]?.pressed || b[3]?.pressed) p0.hp = true;
        if(b[5]?.pressed || b[7]?.pressed) p0.sp = true;
        if(b[4]?.pressed || b[6]?.pressed) p0.grd = true;
      }
    }catch{}
  }
  if(stCur?.dummyLab?.recActive){
    mgb.lib.fightSetInput(0, { l:false, r:false, u:false, d:false, lp:false, hp:false, sp:false, grd:false, tnt:false });
    mgb.lib.fightSetInput(1, p0);
    return;
  }
  mgb.lib.fightSetInput(0, p0);
  if(is2p) mgb.lib.fightSetInput(1, p1);
}
function mugenBuildArcadeQueue(p1Id){
  const demoIds = MUGEN_DEMO_CHARS.map(d => "demo:" + d.id);
  if(mgb.lib && typeof mgb.lib.fightArcadeQueue === "function"){
    return mgb.lib.fightArcadeQueue(mgb.selectRoster?.characters || [], mgb.charList, demoIds, p1Id);
  }
  const pool = [...mgb.charList, ...demoIds].filter(id => id && id !== p1Id);
  if(!pool.length) pool.push(p1Id === demoIds[1] ? demoIds[0] : demoIds[1]);
  return pool.slice(0, 8).map(id => ({ id, name:id.replace(/^demo:/, ""), stage:"", order:1 }));
}
async function mugenStartArcade(opts){
  const o = opts && typeof opts === "object" ? opts : {};
  if(!mgb.lib){ await loadScript("vendor/stepgen-mugen.js"); mgb.lib = window.DayMugen; }
  const p1Id = mgb.cast[0]?.id || MUGEN_DEFAULT_CAST[0].id;
  const queue = mugenBuildArcadeQueue(p1Id);
  if(queue.length && queue[0].id){
    mgb.cast[1] = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1], { id:queue[0].id, enabled:true, pal:0 });
    mugenSaveCast();
  }
  const entered = await mugenFightEnter(Object.assign({
    mode:"arcade", cpuMode:"sparring", vs:!!mgb.vsIntro,
    arcadeQueue:queue, arcadeStageIdx:0, arcadeStreak:0
  }, o));
  if(entered && !o.noCutscene && !o.noVs && mgb.lib?.triggerCutscene){
    mgb.lib.triggerCutscene({ kind:"rival", stageIdx:0, totalStages:queue.length });
  }
  return entered;
}
async function mugenFightNextArcadeStage(){
  const st = mgb.lib?.fightState?.();
  const arc = st && st.arcade;
  if(!arc || !arc.active || !Array.isArray(arc.queue)) return false;
  const nextIdx = (arc.stageIdx || 0) + 1;
  if(nextIdx >= arc.queue.length) return false;
  const opp = arc.queue[nextIdx];
  if(opp && opp.id){
    mgb.cast[1] = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1], { id:opp.id, enabled:true, pal:0 });
    mugenSaveCast();
  }
  if(opp && opp.stage){
    const stem = String(opp.stage).replace(/\.def$/i, "").split("/").pop().toLowerCase();
    const matchSt = (mgb.list || []).find(n => n.toLowerCase() === stem);
    if(matchSt && matchSt !== mgb.name) await mugenUse(matchSt);
    else await mugenSyncCast();
  } else {
    await mugenSyncCast();
  }
  mgb.lib?.fightStart?.({
    mode:"arcade", cpuMode:"sparring", rhythmBonus:mgb.fightRhythm,
    intro:true, liveUi:true,
    arcadeQueue:arc.queue, arcadeStageIdx:nextIdx, arcadeStreak:arc.streak || 0
  });
  mgb.lib?.triggerCutscene?.({ kind:"rival", stageIdx:nextIdx, totalStages:arc.queue.length });
  mgFightCtrl.hudKey = "";
  mgb.at = -1e9;
  mugenTick(typeof performance !== "undefined" ? performance.now() : 0);
  mugenFightSyncHud();
  return true;
}
function mugenDayBetArchetypeFor(id, salt){
  const lo = String(id || "").toLowerCase();
  if(/ryu|ken|sagat|guile/.test(lo)) return (salt % 2 === 0) ? "zoner" : "parry";
  if(/girl|kfg|chun|cammy/.test(lo)) return (salt % 2 === 0) ? "parry" : "rushdown";
  if(/kfm|brawler|zangief|hugo/.test(lo)) return (salt % 2 === 0) ? "brawler" : "rushdown";
  return ["rushdown", "parry", "zoner", "brawler"][salt % 4];
}
function mugenDayBetComputeOdds(id0, id1){
  const recs = mgb.daybet.records || {};
  const rating = id => {
    const r = recs[id] || { w:0, l:0, streak:0 };
    return 1 + r.w * 0.22 - r.l * 0.1 + Math.max(0, r.streak) * 0.16;
  };
  const s0 = Math.max(0.45, rating(id0)), s1 = Math.max(0.45, rating(id1));
  const p0 = s0 / (s0 + s1), p1 = 1 - p0;
  const fmt = p => Math.max(1.25, Math.min(3.4, Math.round((0.92 / Math.max(0.25, p)) * 100) / 100));
  return [fmt(p0), fmt(p1)];
}
function mugenDayBetLoadRecords(){
  const db = mgb.daybet;
  if(db.recordsLoaded) return db.records;
  db.recordsLoaded = true;
  try{
    const saved = typeof LS === "object" && LS?.get ? LS.get("ra_daybet_rec") : null;
    if(saved && typeof saved === "object" && !Array.isArray(saved)){
      for(const k of Object.keys(saved)){
        if(k === "__proto__" || k === "constructor" || k === "prototype") continue;
        const r = saved[k];
        if(!r || typeof r !== "object") continue;
        db.records[k] = {
          w: Math.max(0, r.w | 0),
          l: Math.max(0, r.l | 0),
          streak: Math.max(0, r.streak | 0),
          upsets: Math.max(0, r.upsets | 0),
          titles: Math.max(0, r.titles | 0)
        };
      }
    }
  }catch{}
  return db.records;
}
function mugenDayBetSaveRecords(){
  try{
    if(typeof LS === "object" && LS?.set) LS.set("ra_daybet_rec", mgb.daybet.records);
  }catch{}
}
function mugenBuildTournamentBracket(poolIds, records){
  const rec = records && typeof records === "object" ? records : {};
  const clean = (Array.isArray(poolIds) ? poolIds : []).filter(Boolean);
  const basePool = clean.length ? clean : ["demo:synth_striker", "demo:beat_breaker"];
  const seeds = [];
  for(let i = 0; i < 8; i++){
    const id = basePool[i % basePool.length];
    const pal = Math.floor(i / basePool.length) % 4;
    seeds.push({
      seed: i + 1,
      id,
      pal,
      name: id.replace(/^demo:/, ""),
      w: rec[id]?.w || 0,
      l: rec[id]?.l || 0,
      titles: rec[id]?.titles || 0
    });
  }
  const r1 = [
    { p1: seeds[0], p2: seeds[7], winner: null },
    { p1: seeds[3], p2: seeds[4], winner: null },
    { p1: seeds[1], p2: seeds[6], winner: null },
    { p1: seeds[2], p2: seeds[5], winner: null }
  ];
  const r2 = [{ p1: null, p2: null, winner: null }, { p1: null, p2: null, winner: null }];
  const r3 = [{ p1: null, p2: null, winner: null }];
  return {
    active: true,
    seeds,
    rounds: [r1, r2, r3],
    roundNames: ["QUARTERFINALS", "SEMIFINALS", "GRAND FINALS"],
    roundIdx: 0,
    matchIdx: 0,
    champion: null
  };
}
function mugenAdvanceTournament(tourn, winnerSlot){
  if(!tourn || !Array.isArray(tourn.rounds)) return { done: false };
  const r = tourn.rounds[tourn.roundIdx];
  const m = r && r[tourn.matchIdx];
  if(!m || !m.p1 || !m.p2) return { done: false };
  const winEnt = winnerSlot === 1 ? m.p2 : m.p1;
  m.winner = winnerSlot === 1 ? 1 : 0;
  const nxtRound = tourn.roundIdx + 1;
  if(nxtRound < tourn.rounds.length){
    const dstMatch = tourn.rounds[nxtRound][Math.floor(tourn.matchIdx / 2)];
    if(dstMatch){
      if(tourn.matchIdx % 2 === 0) dstMatch.p1 = winEnt;
      else dstMatch.p2 = winEnt;
    }
  }
  if(tourn.matchIdx + 1 < r.length){
    tourn.matchIdx++;
    return { done: false, roundIdx: tourn.roundIdx, matchIdx: tourn.matchIdx, champion: null };
  }
  if(nxtRound < tourn.rounds.length){
    tourn.roundIdx = nxtRound;
    tourn.matchIdx = 0;
    return { done: false, roundIdx: tourn.roundIdx, matchIdx: 0, champion: null };
  }
  tourn.active = false;
  tourn.champion = winEnt;
  return { done: true, champion: winEnt, roundIdx: tourn.roundIdx, matchIdx: tourn.matchIdx };
}
async function mugenStartDayBetTournament(opts){
  const o = opts && typeof opts === "object" ? opts : {};
  mugenDayBetLoadRecords();
  const realChars = [...(mgb.charList || [])];
  const demoIds = MUGEN_DEMO_CHARS.map(d => "demo:" + d.id);
  const pool = realChars.length >= 2 ? realChars : [...realChars, ...demoIds];
  const br = mugenBuildTournamentBracket(pool, mgb.daybet.records);
  mgb.daybet.tournament = br;
  mgb.daybet.matchNo = 0;
  mgb.daybet.crowdPot = Math.max(0, mgb.daybet.crowdPot || 0);
  return mugenStartDayBet({ ...o, keepCast: false, keepMatch: false });
}
async function mugenStartDayBet(opts){
  const o = opts && typeof opts === "object" ? opts : {};
  if(mgb.daybetBusy) return false;
  mgb.daybetBusy = true;
  mugenDayBetLoadRecords();
  try{
    if(!mgb.lib){ await loadScript("vendor/stepgen-mugen.js"); mgb.lib = window.DayMugen; }
    const db = mgb.daybet;
    if(o.clearTournament) db.tournament = null;
    db.matchNo = (db.matchNo || 0) + 1;
    const realChars = [...(mgb.charList || [])];
    const demoIds = MUGEN_DEMO_CHARS.map(d => "demo:" + d.id);
    const charPool = realChars.length >= 2 ? realChars : [...realChars, ...demoIds];
    const realStages = [...(mgb.list || [])];
    const stagePool = realStages.length ? realStages : MUGEN_DEMO_STAGES.map(d => "demo:" + d.id);
    const tMatch = (!o.keepMatch && db.tournament && db.tournament.active)
      ? db.tournament.rounds?.[db.tournament.roundIdx]?.[db.tournament.matchIdx]
      : null;
    if(tMatch && tMatch.p1 && tMatch.p2){
      mgb.cast[0] = Object.assign({}, mgb.cast[0] || MUGEN_DEFAULT_CAST[0], { id:tMatch.p1.id, enabled:true, pal:tMatch.p1.pal || 0 });
      mgb.cast[1] = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1], { id:tMatch.p2.id, enabled:true, pal:(tMatch.p1.id === tMatch.p2.id && (tMatch.p1.pal || 0) === (tMatch.p2.pal || 0)) ? ((tMatch.p2.pal || 0) + 1) : (tMatch.p2.pal || 0) });
      mugenSaveCast();
      const stPick = stagePool[(db.matchNo - 1) % stagePool.length];
      if(stPick && stPick !== mgb.name) await mugenUse(stPick);
      else await mugenSyncCast();
    } else if(!o.keepMatch && charPool.length >= 2){
      let id0 = mgb.cast[0]?.id, id1 = mgb.cast[1]?.id;
      if(!o.keepCast){
        const shift = (db.matchNo - 1) % charPool.length;
        id0 = charPool[shift];
        let idx1 = (shift + 1 + ((db.matchNo >> 1) % Math.max(1, charPool.length - 1))) % charPool.length;
        if(idx1 === shift) idx1 = (shift + 1) % charPool.length;
        id1 = charPool[idx1];
        if(id0 === id1 && charPool.length >= 2) id1 = charPool[(shift + 1) % charPool.length];
        if(`${id0}|${id1}` === db.lastPair && charPool.length >= 3){
          id1 = charPool[(idx1 + 1) % charPool.length];
          if(id1 === id0) id1 = charPool[(idx1 + 2) % charPool.length];
        }
        db.lastPair = `${id0}|${id1}`;
        mgb.cast[0] = Object.assign({}, mgb.cast[0] || MUGEN_DEFAULT_CAST[0], { id:id0, enabled:true, pal:0 });
        mgb.cast[1] = Object.assign({}, mgb.cast[1] || MUGEN_DEFAULT_CAST[1], { id:id1, enabled:true, pal:id0 === id1 ? 1 : (db.matchNo % 2) });
        mugenSaveCast();
      }
      const stPick = stagePool[(db.matchNo - 1) % stagePool.length];
      if(stPick && stPick !== mgb.name) await mugenUse(stPick);
      else await mugenSyncCast();
    } else {
      await mugenEnsureCast();
    }
    const id0 = mgb.cast[0]?.id || "p1", id1 = mgb.cast[1]?.id || "p2";
    const archs = o.archetypes || [mugenDayBetArchetypeFor(id0, db.matchNo), mugenDayBetArchetypeFor(id1, db.matchNo + 1)];
    const odds = mugenDayBetComputeOdds(id0, id1);
    const streaks = [(db.records[id0]?.streak || 0), (db.records[id1]?.streak || 0)];
    db.pick = -1;
    db.odds = odds.slice();
    db.baseOdds = odds.slice();
    if(db.chatPool){
      db.chatPool.wagers.clear();
      db.chatPool.totals = [0, 0];
      db.chatPool.counts = [0, 0];
    }
    db.archetypes = archs;
    db.settledMatch = 0;
    db.lastPayout = "";
    const skipBet = !!o.skipBet;
    db.phase = skipBet ? "live" : "betting";
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    db.betEndsAt = skipBet ? 0 : nowMs + (Number(o.betMs) > 0 ? Number(o.betMs) : 12000);
    db.nextMatchAt = 0;
    const cs0 = mgb.lib?.charState?.()?.[0]?.name || id0.replace(/^demo:/, "");
    const cs1 = mgb.lib?.charState?.()?.[1]?.name || id1.replace(/^demo:/, "");
    const tTag = (db.tournament && db.tournament.active)
      ? `${db.tournament.roundNames[db.tournament.roundIdx]} #${db.tournament.matchIdx + 1}`
      : `MATCH #${db.matchNo}`;
    db.ticker = skipBet
      ? `LIVE ${tTag}: ${cs0.toUpperCase()} vs ${cs1.toUpperCase()}!`
      : `${tTag}: ${cs0.toUpperCase()} (${archs[0].toUpperCase()} ${odds[0]}x) vs ${cs1.toUpperCase()} (${archs[1].toUpperCase()} ${odds[1]}x)${db.crowdPot > 0 ? ` · POT +$${db.crowdPot}` : ""}`;
    const exCfg = { betOpen:!skipBet, archetypes:archs, odds, streaks };
    await mugenFightEnter({
      mode:"exhibition", cpuMode:"sparring", rhythmBonus:mgb.fightRhythm,
      trainingHud:false, intro:true, vs:!!mgb.vsIntro && !o.noVs, roundsToWin:1, exhibition:exCfg
    });
    if(mgb.vsIntro && !o.noVs){
      mgb.lib?.triggerVsSplash?.({
        p1Sub:`${archs[0].toUpperCase()} · ${odds[0]}x${streaks[0] >= 2 ? " · " + streaks[0] + "W" : ""}`,
        p2Sub:`${archs[1].toUpperCase()} · ${odds[1]}x${streaks[1] >= 2 ? " · " + streaks[1] + "W" : ""}`
      });
    }
    mugenPlayMotifSfx("round1");
    mgFightCtrl.hudKey = "";
    mugenFightSyncHud();
    return true;
  } finally {
    mgb.daybetBusy = false;
  }
}
function mugenDayBetLoadChatWallets(){
  const db = mgb.daybet;
  const cp = db.chatPool ||= { wagers:new Map(), totals:[0, 0], counts:[0, 0], wallets:{}, walletsLoaded:false, lastWinners:[] };
  if(cp.walletsLoaded) return cp.wallets;
  cp.walletsLoaded = true;
  try{
    if(typeof LS === "object" && LS?.get){
      const raw = LS.get("ra_daybet_chat");
      if(raw && typeof raw === "object" && !Array.isArray(raw)){
        const clean = {};
        for(const [k, v] of Object.entries(raw).slice(0, 200)){
          if(["__proto__", "constructor", "prototype"].includes(k)) continue;
          if(v && typeof v === "object" && Number.isFinite(+v.bucks)){
            clean[k] = {
              name:String(v.name || k).slice(0, 25),
              bucks:Math.max(0, Math.min(10000000, Math.round(+v.bucks))),
              wins:Math.max(0, Math.round(+v.wins || 0))
            };
          }
        }
        cp.wallets = clean;
      }
    }
  }catch{}
  return cp.wallets;
}
function mugenDayBetSaveChatWallets(){
  try{
    const cp = mgb.daybet?.chatPool;
    if(!cp || typeof LS !== "object" || !LS?.set) return;
    const keys = Object.keys(cp.wallets).slice(0, 200);
    const out = {};
    for(const k of keys) out[k] = cp.wallets[k];
    LS.set("ra_daybet_chat", out);
  }catch{}
}
function mugenDayBetRecomputePoolOdds(){
  const db = mgb.daybet;
  const cp = db.chatPool;
  if(!cp) return;
  const t0 = cp.totals[0] || 0, t1 = cp.totals[1] || 0, sum = t0 + t1;
  const b0 = db.baseOdds?.[0] || 1.85, b1 = db.baseOdds?.[1] || 1.95;
  if(sum <= 0){ db.odds = [b0, b1]; return; }
  const r0 = (t0 + 250) / (sum + 500), r1 = (t1 + 250) / (sum + 500);
  const clampOdd = (base, ratio) => Math.max(1.15, Math.min(5.0, Math.round(((base * 0.45) + ((0.94 / Math.max(0.18, ratio)) * 0.55)) * 100) / 100));
  db.odds = [clampOdd(b0, r0), clampOdd(b1, r1)];
}
function mugenDayBetPlaceChat(userId, displayName, side, amount, allIn){
  const db = mgb.daybet;
  if(mgb.fightMode !== "exhibition" || db.phase !== "betting") return { ok:false, reason:"betting_closed" };
  const cp = db.chatPool ||= { wagers:new Map(), totals:[0, 0], counts:[0, 0], wallets:{}, walletsLoaded:false, lastWinners:[] };
  mugenDayBetLoadChatWallets();
  const uid = String(userId || "").trim().slice(0, 64);
  if(!uid || ["__proto__", "constructor", "prototype"].includes(uid)) return { ok:false, reason:"bad_user" };
  if(cp.wagers.has(uid) || cp.wagers.size >= 512) return { ok:false, reason:"already_bet" };
  const s = side === 1 ? 1 : 0;
  if(!cp.wallets[uid]){
    if(Object.keys(cp.wallets).length >= 200){
      const firstK = Object.keys(cp.wallets)[0];
      if(firstK) delete cp.wallets[firstK];
    }
    cp.wallets[uid] = { name:String(displayName || "Viewer").slice(0, 25), bucks:1000, wins:0 };
  }
  const wRec = cp.wallets[uid];
  wRec.name = String(displayName || wRec.name || "Viewer").slice(0, 25);
  if(wRec.bucks < 10) wRec.bucks = 250;
  const req = allIn ? wRec.bucks : Math.max(10, Math.round(Number(amount) || 0));
  const wager = Math.min(wRec.bucks, req);
  if(wager < 10) return { ok:false, reason:"insufficient_bucks" };
  cp.wagers.set(uid, { userId:uid, name:wRec.name, side:s, amount:wager });
  cp.totals[s] += wager;
  cp.counts[s]++;
  mugenDayBetRecomputePoolOdds();
  const nm = (mgb.lib?.charState?.()?.[s]?.name || mgb.cast[s]?.id || `P${s + 1}`).toUpperCase();
  db.ticker = `[CHAT BET] ${wRec.name} wagered $${wager} on ${nm}! (Pool $${cp.totals[0]} vs $${cp.totals[1]})`;
  mgFightCtrl.hudKey = "";
  if(mgb.fightOn) mugenFightSyncHud();
  return { ok:true, wager, side:s, totals:cp.totals.slice(), odds:db.odds.slice() };
}
function mugenDayBetPlace(slot, customWager){
  const db = mgb.daybet;
  if(mgb.fightMode !== "exhibition" || db.phase !== "betting") return false;
  const s = slot === 1 ? 1 : 0;
  if(Number.isFinite(+customWager) && +customWager > 0) db.wager = Math.min(db.bucks, Math.max(50, Math.round(+customWager)));
  db.wager = Math.max(0, Math.min(db.bucks, db.wager || 100));
  if(db.wager <= 0 && db.bucks > 0) db.wager = Math.min(100, db.bucks);
  db.pick = s;
  const nm = (mgb.lib?.charState?.()?.[s]?.name || mgb.cast[s]?.id || `P${s + 1}`).toUpperCase();
  db.ticker = `BET LOCKED: $${db.wager} ON ${nm} AT ${db.odds[s]}x (${db.archetypes[s].toUpperCase()})!`;
  mugenPlayMotifSfx("confirm");
  mgFightCtrl.hudKey = "";
  mugenFightSyncHud();
  return true;
}
function mugenDayBetLockFight(){
  const db = mgb.daybet;
  if(mgb.fightMode !== "exhibition" || db.phase !== "betting") return false;
  db.phase = "live";
  db.betEndsAt = 0;
  mgb.lib?.fightSetExhibition?.({ betOpen:false });
  mgb.lib?.dismissVsSplash?.();
  const cs = mgb.lib?.charState?.() || [];
  const n0 = (cs[0]?.name || "P1").toUpperCase(), n1 = (cs[1]?.name || "P2").toUpperCase();
  db.ticker = `ALL BETS LOCKED! ${n0} vs ${n1} — FIGHT!`;
  mugenPlayMotifSfx("fight");
  mgFightCtrl.hudKey = "";
  mugenFightSyncHud();
  return true;
}
function mugenDayBetTick(now){
  if(!mgb.fightOn || mgb.fightMode !== "exhibition" || mgb.daybetBusy) return;
  const db = mgb.daybet;
  const st = mgb.lib?.fightState?.();
  if(!st) return;
  if(db.phase === "betting" && db.betEndsAt > 0 && now >= db.betEndsAt){
    mugenDayBetLockFight();
    return;
  }
  if(db.phase === "live" && st.matchWinner >= 0 && db.settledMatch !== db.matchNo){
    db.settledMatch = db.matchNo;
    mugenDayBetLoadRecords();
    const w = st.matchWinner;
    const id0 = mgb.cast[0]?.id || "p1", id1 = mgb.cast[1]?.id || "p2";
    const winId = w === 0 ? id0 : w === 1 ? id1 : "";
    const loseId = w === 0 ? id1 : w === 1 ? id0 : "";
    const ensureRec = id => (db.records[id] || (db.records[id] = { w:0, l:0, streak:0, upsets:0, titles:0 }));
    if(winId && loseId){
      const rw = ensureRec(winId), rl = ensureRec(loseId);
      rw.w++; rw.streak = Math.max(1, (rw.streak || 0) + 1);
      if(db.odds[w] >= 2.0) rw.upsets = (rw.upsets || 0) + 1;
      rl.l++; rl.streak = 0;
    }
    const winName = (mgb.lib?.charState?.()?.[w]?.name || (w === 0 ? "P1" : w === 1 ? "P2" : "DRAW")).toUpperCase();
    let msg = w === 2 ? "DOUBLE K.O. DRAW — BETS PUSHED!" : `${winName} WINS!`;
    if(w !== 2 && db.odds[w] >= 2.0){
      mugenFightSynthSfx("upsetSwell");
      mugenPlayMotifSfx("upset");
    }
    const potBonus = Math.max(0, db.crowdPot || 0);
    if(db.chatPool && db.chatPool.wagers && db.chatPool.wagers.size){
      mugenDayBetLoadChatWallets();
      const cp = db.chatPool;
      cp.lastWinners = [];
      const winPoolTotal = w === 2 ? 0 : Math.max(0, cp.totals[w] || 0);
      for(const b of cp.wagers.values()){
        const wRec = cp.wallets[b.userId] || (cp.wallets[b.userId] = { name:b.name, bucks:1000, wins:0 });
        if(w === 2){
          cp.lastWinners.push({ name:b.name, delta:0, note:"PUSH" });
        } else if(b.side === w){
          const potCut = winPoolTotal > 0 ? Math.round((b.amount / winPoolTotal) * potBonus) : 0;
          const profit = Math.round(b.amount * (db.odds[w] - 1)) + potCut;
          wRec.bucks = Math.min(10000000, wRec.bucks + profit);
          wRec.wins = (wRec.wins || 0) + 1;
          cp.lastWinners.push({ name:b.name, delta:profit, note:`+$${profit}` });
        } else {
          wRec.bucks = Math.max(0, wRec.bucks - b.amount);
          if(wRec.bucks < 50) wRec.bucks += 250;
        }
      }
      cp.lastWinners.sort((a, b) => b.delta - a.delta);
      mugenDayBetSaveChatWallets();
      if(w !== 2 && cp.lastWinners.length){
        msg += ` · CHAT MVP: ${cp.lastWinners[0].name} (+$${cp.lastWinners[0].delta})!`;
      }
    }
    if(db.pick === 0 || db.pick === 1){
      if(w === 2){
        db.lastPayout = "PUSH ($0)";
      } else if(db.pick === w){
        const profit = Math.round(db.wager * (db.odds[w] - 1)) + potBonus;
        db.bucks = Math.max(0, db.bucks + profit);
        const upset = (db.odds[w] >= 2.0) ? " HUGE UPSET!" : "";
        db.lastPayout = `+$${profit}${upset}`;
        msg = `${winName} WINS!${upset} YOU WON +$${profit}!`;
      } else {
        db.bucks = Math.max(0, db.bucks - db.wager);
        db.lastPayout = `-$${db.wager}`;
        msg = `${winName} WINS! BET LOST (-$${db.wager})`;
        if(db.bucks < 50){
          db.bucks += 250;
          msg += " · HOUSE BAILOUT +$250!";
        }
      }
    }
    if(w !== 2) db.crowdPot = 0;
    if(db.tournament && db.tournament.active){
      const adv = mugenAdvanceTournament(db.tournament, w === 2 ? 0 : w);
      if(adv.done && adv.champion){
        const rc = ensureRec(adv.champion.id);
        rc.titles = (rc.titles || 0) + 1;
        msg = `🏆 TOURNAMENT CHAMPION: ${adv.champion.name.toUpperCase()}! · ${msg}`;
        mugenFightSynthSfx("upsetSwell");
      }
    }
    mugenDayBetSaveRecords();
    db.ticker = msg;
    db.phase = "payout";
    db.nextMatchAt = now + 4000;
    mgFightCtrl.hudKey = "";
    mugenFightSyncHud();
    return;
  }
  if(db.phase === "payout" && db.nextMatchAt > 0 && now >= db.nextMatchAt){
    if(db.tournament && !db.tournament.active && db.tournament.champion) mugenStartDayBetTournament();
    else mugenStartDayBet();
  }
}
function mugenArcadeSelectClose(){
  if(typeof document === "undefined") return false;
  const m = $("#mgf_select_modal");
  if(!m) return false;
  m._cleanup?.();
  m.remove();
  mgFightCtrl.hudKey = "";
  if(mgb.fightOn) mugenFightSyncHud();
  return true;
}
async function mugenArcadeSelectOpen(opts){
  const o = opts && typeof opts === "object" ? opts : {};
  if(typeof document === "undefined") return false;
  if(o.closeStudio && $("#setup")?.classList?.contains?.("show") && typeof closeSetupModal === "function") closeSetupModal();
  if(!mgb.lib){ await loadScript("vendor/stepgen-mugen.js"); mgb.lib = window.DayMugen; }
  if(!mgb.on) await bgUse("mugen", mgb.name || (mgb.list[0] || ("demo:" + MUGEN_DEMO_STAGES[0].id)));
  await mugenEnsureCast();
  mugenDayBetLoadRecords();
  mugenArcadeSelectClose();
  let cursor = 0;
  let selMode = (o.mode && ["versus", "arcade", "2p", "training", "exhibition"].includes(o.mode)) ? o.mode : (mgb.fightMode === "exhibition" ? "exhibition" : "versus");
  const MODE_DESCS = {
    versus:"First-to-2 rounds against the sparring AI CPU.",
    arcade:"Best-of-3 arcade ladder across your imported & built-in roster.",
    "2p":"Two human players on one keyboard (WASD+JKLU vs Arrows+1/2/3/0).",
    training:"Free practice lab with dummy controls, frame data, & combo trials.",
    exhibition:"Watch CPU vs CPU battles & wager DayBucks + Twitch chat !bet."
  };
  const modal = document.createElement("div");
  modal.id = "mgf_select_modal";
  modal.className = "show";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-label", "Arcade Character Select");
  modal.innerHTML = `<div class="mgf_sel_card">
    <div class="mgf_sel_top">
      <div><b class="mgf_sel_ttl">ARCADE CHARACTER SELECT</b> <span class="mgf_sel_sub" id="mgf_sel_sub">Click = P1, Shift/Right-click = P2, or drop .zips</span></div>
      <div class="mgf_sel_top_btns">
        <button type="button" id="mgf_sel_imp" class="mgs_bulk_btn" title="Select 1 or more character/stage .zip files">+ Import .zips / Folder</button>
        <button type="button" id="mgf_sel_swap">Swap P1↔P2</button>
        <button type="button" id="mgf_sel_rnd">Random</button>
        <button type="button" id="mgf_sel_close" aria-label="Close select">×</button>
      </div>
    </div>
    <div id="mgf_sel_imp_stat" class="mgf_sel_imp_stat" hidden aria-live="polite"></div>
    <div class="mgf_sel_vsrow">
      <div class="mgf_sel_fighter p1 on" id="mgf_sel_card0">
        <div class="mgf_sel_portwrap"><img id="mgf_sel_img0" alt="P1 Portrait" hidden><span class="mgf_sel_noport">P1</span></div>
        <div class="mgf_sel_meta">
          <div class="mgf_sel_tag">PLAYER 1 · CLICK GRID TO PICK</div>
          <b class="mgf_sel_name" id="mgf_sel_nm0">Player 1</b>
          <div class="mgf_sel_stats" id="mgf_sel_st0">HP 1000</div>
          <div class="mgf_sel_pal"><button type="button" id="mgf_sel_pal0p">◀</button><span id="mgf_sel_pal0">Pal 1</span><button type="button" id="mgf_sel_pal0n">▶</button></div>
        </div>
      </div>
      <div class="mgf_sel_vsbadge">VS</div>
      <div class="mgf_sel_fighter p2" id="mgf_sel_card1">
        <div class="mgf_sel_portwrap"><img id="mgf_sel_img1" alt="P2 Portrait" hidden><span class="mgf_sel_noport">P2</span></div>
        <div class="mgf_sel_meta">
          <div class="mgf_sel_tag">PLAYER 2 / CPU</div>
          <b class="mgf_sel_name" id="mgf_sel_nm1">Player 2</b>
          <div class="mgf_sel_stats" id="mgf_sel_st1">HP 1000</div>
          <div class="mgf_sel_pal"><button type="button" id="mgf_sel_pal1p">◀</button><span id="mgf_sel_pal1">Pal 1</span><button type="button" id="mgf_sel_pal1n">▶</button></div>
        </div>
      </div>
    </div>
    <div class="mgf_sel_sec"><span>Fighters</span><div class="mgf_sel_picktog"><button type="button" id="mgf_sel_tog0" class="on">Picking P1</button><button type="button" id="mgf_sel_tog1">Picking P2</button></div></div>
    <div class="mgf_sel_grid" id="mgf_sel_grid"></div>
    <div class="mgf_sel_sec"><span>Stage</span><span id="mgf_sel_stglbl">Stage</span></div>
    <div class="mgf_sel_stages" id="mgf_sel_stages"></div>
    <div id="mgf_sel_mode_desc" class="mgf_sel_mode_desc">${MODE_DESCS[selMode] || ""}</div>
    <div class="mgf_sel_ftr">
      <div class="mgf_sel_modes" id="mgf_sel_modes">
        <button type="button" data-sm="versus">VS CPU</button>
        <button type="button" data-sm="arcade">Arcade</button>
        <button type="button" data-sm="2p">2P Local</button>
        <button type="button" data-sm="training">Combo Lab</button>
        <button type="button" data-sm="exhibition">DayBet!</button>
      </div>
      <button type="button" id="mgf_sel_go" class="mgf_sel_go">FIGHT!</button>
    </div>
  </div>`;
  ((typeof document !== "undefined" && document.fullscreenElement) || document.body).append(modal);
  const pool = () => [
    ...mgb.charList.map(n => ({ id:n, label:n, real:true })),
    ...MUGEN_DEMO_CHARS.map(d => ({ id:"demo:" + d.id, label:d.name.split(" (")[0], real:false }))
  ];
  const stageList = () => [
    ...mgb.list.map(n => ({ id:n, label:n, real:true })),
    ...MUGEN_DEMO_STAGES.map(d => ({ id:"demo:" + d.id, label:d.name, real:false }))
  ];
  const render = () => {
    const cs = mgb.lib?.charState?.() || [];
    for(const i of [0, 1]){
      const cfg = mgb.cast[i] || MUGEN_DEFAULT_CAST[i];
      const cState = cs[i];
      const port = cState?.ok ? mgb.lib?.charPortrait?.(i, { size:"large" }) : null;
      const pUrl = port?.dataUrl || mgb.portThumbCache.get(cfg.id) || "";
      if(cfg.id && pUrl && !mgb.portThumbCache.has(cfg.id)) mgb.portThumbCache.set(cfg.id, pUrl);
      const im = $("#mgf_sel_img" + i);
      const np = im?.parentElement?.querySelector?.(".mgf_sel_noport");
      if(im){
        if(pUrl){ im.src = pUrl; im.hidden = false; if(np) np.hidden = true; }
        else { im.removeAttribute("src"); im.hidden = true; if(np) np.hidden = false; }
      }
      $("#mgf_sel_card" + i)?.classList?.toggle?.("on", cursor === i);
      $("#mgf_sel_tog" + i)?.classList?.toggle?.("on", cursor === i);
      const nm = cState?.name || cfg.id?.replace(/^demo:/, "") || `Player ${i + 1}`;
      if($("#mgf_sel_nm" + i)) $("#mgf_sel_nm" + i).textContent = nm;
      const spd = cState?.cns?.normWalkFwd ?? cState?.cns?.walkFwd ?? 2.6;
      const mvN = cState?.cnsMoveCount ? ` · ${cState.cnsMoveCount} CNS Moves` : "";
      const rec = mgb.daybet.records?.[cfg.id];
      const recTxt = (rec && (rec.w || rec.l || rec.titles)) ? ` · ${rec.w || 0}-${rec.l || 0}${rec.titles ? " 🏆" + rec.titles : ""}` : "";
      if($("#mgf_sel_st" + i)) $("#mgf_sel_st" + i).textContent = cState?.cns?.ok ? `HP ${cState.cns.life} · SPD ${Number(spd).toFixed(1)}${mvN}${recTxt}` : (cState?.ok ? `${cState.sprites} sprites${recTxt}` : "Loading...");
      const pTot = Math.max(1, cState?.palCount || 1);
      if($("#mgf_sel_pal" + i)) $("#mgf_sel_pal" + i).textContent = `Pal ${((cfg.pal || 0) % pTot) + 1}/${pTot}`;
    }
    const grid = $("#mgf_sel_grid");
    if(grid){
      grid.innerHTML = "";
      for(const it of pool()){
        const b = document.createElement("button");
        b.type = "button";
        const isP1 = mgb.cast[0]?.id === it.id, isP2 = mgb.cast[1]?.id === it.id;
        b.className = "mgf_sel_rtile" + (isP1 ? " p1" : "") + (isP2 ? " p2" : "") + (it.real ? " real" : "");
        b.setAttribute("data-charid", it.id);
        b.title = `${it.label} — Click = active slot, Shift/Right-click = P2`;
        const thumb = mgb.portThumbCache.get(it.id);
        if(thumb){ const im = document.createElement("img"); im.src = thumb; im.alt = it.label; b.append(im); }
        const sp = document.createElement("span");
        sp.textContent = it.label;
        b.append(sp);
        const assignSlot = async sl => {
          mgb.cast[sl] = Object.assign({}, mgb.cast[sl] || MUGEN_DEFAULT_CAST[sl], { id:it.id, enabled:true, pal:0 });
          mugenSaveCast();
          mugenPlayMotifSfx("cursor");
          await mugenSyncCast();
          render();
        };
        b.onclick = ev => assignSlot(ev?.shiftKey ? 1 : cursor);
        b.oncontextmenu = ev => { ev?.preventDefault?.(); assignSlot(1); };
        grid.append(b);
      }
    }
    const stWrap = $("#mgf_sel_stages");
    if(stWrap){
      stWrap.innerHTML = "";
      if($("#mgf_sel_stglbl")) $("#mgf_sel_stglbl").textContent = (mgb.name || "").replace(/^demo:/, "");
      for(const st of stageList()){
        const b = document.createElement("button");
        b.type = "button";
        b.className = "mgf_sel_stbtn" + (mgb.name === st.id ? " on" : "") + (st.real ? " real" : "");
        b.setAttribute("data-stageid", st.id);
        b.textContent = st.label;
        b.onclick = async () => {
          mugenPlayMotifSfx("cursor");
          await mugenUse(st.id);
          render();
        };
        stWrap.append(b);
      }
    }
    if($("#mgf_sel_mode_desc")) $("#mgf_sel_mode_desc").textContent = MODE_DESCS[selMode] || "";
    $("#mgf_sel_modes")?.querySelectorAll?.("button[data-sm]")?.forEach?.(btn => {
      btn.classList.toggle("on", btn.getAttribute("data-sm") === selMode);
    });
  };
  const stepPal = async (slot, delta) => {
    const cs = mgb.lib?.charState?.()?.[slot];
    const pTot = Math.max(1, cs?.palCount || 1);
    const cur = mgb.cast[slot]?.pal || 0;
    mgb.cast[slot] = Object.assign({}, mgb.cast[slot] || MUGEN_DEFAULT_CAST[slot], { pal: (cur + delta + pTot) % pTot });
    mugenSaveCast();
    mugenPlayMotifSfx("cursor");
    mgb.lib?.setCharSlot?.(slot, { palIdx: mgb.cast[slot].pal });
    await mugenSyncCast();
    render();
  };
  if($("#mgf_sel_imp")){
    $("#mgf_sel_imp").onclick = () => {
      const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:".zip,.def,.sff,.air,.act,.snd,.fnt" });
      inp.onchange = async () => {
        const files = [...(inp.files || [])];
        inp.value = "";
        if(!files.length) return;
        await mugenImportDropFiles(files, "auto");
        render();
      };
      inp.click();
    };
  }
  modal.ondragover = e => { e?.preventDefault?.(); e?.stopPropagation?.(); modal.classList?.add?.("drag"); };
  modal.ondragleave = e => { e?.preventDefault?.(); modal.classList?.remove?.("drag"); };
  modal.ondrop = async e => {
    e?.preventDefault?.(); e?.stopPropagation?.();
    modal.classList?.remove?.("drag");
    const files = await mugenReadDropItems(e?.dataTransfer);
    if(files.length){ await mugenImportDropFiles(files, "auto"); render(); }
  };
  $("#mgf_sel_card0").onclick = () => { cursor = 0; mugenPlayMotifSfx("cursor"); render(); };
  $("#mgf_sel_card1").onclick = () => { cursor = 1; mugenPlayMotifSfx("cursor"); render(); };
  $("#mgf_sel_tog0").onclick = () => { cursor = 0; mugenPlayMotifSfx("cursor"); render(); };
  $("#mgf_sel_tog1").onclick = () => { cursor = 1; mugenPlayMotifSfx("cursor"); render(); };
  $("#mgf_sel_pal0p").onclick = ev => { ev?.stopPropagation?.(); stepPal(0, -1); };
  $("#mgf_sel_pal0n").onclick = ev => { ev?.stopPropagation?.(); stepPal(0, 1); };
  $("#mgf_sel_pal1p").onclick = ev => { ev?.stopPropagation?.(); stepPal(1, -1); };
  $("#mgf_sel_pal1n").onclick = ev => { ev?.stopPropagation?.(); stepPal(1, 1); };
  $("#mgf_sel_swap").onclick = async () => {
    const t = mgb.cast[0]; mgb.cast[0] = mgb.cast[1]; mgb.cast[1] = t;
    mugenSaveCast(); mugenPlayMotifSfx("confirm"); await mugenSyncCast(); render();
  };
  $("#mgf_sel_rnd").onclick = async () => {
    const p = pool(); if(!p.length) return;
    const i0 = Math.floor(Math.random() * p.length);
    let i1 = Math.floor(Math.random() * p.length);
    if(p.length >= 2 && i1 === i0) i1 = (i0 + 1) % p.length;
    mgb.cast[0] = Object.assign({}, mgb.cast[0], { id:p[i0].id, enabled:true, pal:0 });
    mgb.cast[1] = Object.assign({}, mgb.cast[1], { id:p[i1].id, enabled:true, pal:i0 === i1 ? 1 : 0 });
    mugenSaveCast(); mugenPlayMotifSfx("confirm"); await mugenSyncCast(); render();
  };
  $("#mgf_sel_modes").onclick = ev => {
    const b = ev?.target?.closest?.("button[data-sm]");
    if(!b) return;
    selMode = b.getAttribute("data-sm");
    mugenPlayMotifSfx("cursor");
    render();
  };
  $("#mgf_sel_close").onclick = () => { mugenPlayMotifSfx("cancel"); mugenArcadeSelectClose(); };
  $("#mgf_sel_go").onclick = async () => {
    mugenPlayMotifSfx("confirm");
    mugenArcadeSelectClose();
    if(selMode === "arcade") await mugenStartArcade();
    else if(selMode === "exhibition") await mugenStartDayBet({ keepCast:true, keepMatch:true });
    else if(selMode === "training"){
      await mugenFightEnter({ mode:"training", cpuMode:"stand", trainingHud:true, rhythmBonus:mgb.fightRhythm, vs:false });
      mgb.lib?.fightStartComboDemo?.(2, { loop:true });
    } else {
      await mugenFightEnter({ mode:selMode, cpuMode:selMode === "2p" ? "p2" : "sparring", vs:!!mgb.vsIntro });
    }
  };
  modal.onclick = e => { if(e.target === modal){ mugenPlayMotifSfx("cancel"); mugenArcadeSelectClose(); } };
  const onEsc = e => { if(e.key === "Escape"){ e.preventDefault?.(); e.stopPropagation?.(); e.stopImmediatePropagation?.(); mugenPlayMotifSfx("cancel"); mugenArcadeSelectClose(); } };
  addEventListener("keydown", onEsc, true);
  modal._cleanup = () => removeEventListener("keydown", onEsc, true);
  render();
  return true;
}
function mugenFightSyncHud(){
  const root = $("#mgf_hud");
  if(!root || !mgb.fightOn) return;
  const st = mgb.lib?.fightState?.();
  const hb = !!mgb.lib?.MG?.guides?.hitboxes;
  const showPad = mgb.fightShowPad != null ? !!mgb.fightShowPad : (typeof innerWidth === "number" && innerWidth <= 600);
  const f0 = st?.f?.[0], f1 = st?.f?.[1];
  const winsStr = Array.isArray(st?.wins) ? st.wins.join("-") : "0-0";
  const stageClr = !!(st?.arcade?.active && st.arcade.stageClear && !st.arcade.cleared);
  const arcCleared = !!(st?.arcade?.active && st.arcade.cleared);
  const labOn = !!(st?.trainingHud);
  const mvOpen = !!mgb.fightMovesOpen;
  const reelOpen = !!mgb.fightReelOpen;
  const twOpen = !!mgb.fightTwOpen;
  const brkOpen = !!mgb.fightBracketOpen;
  const voiceOpen = !!mgb.fightVoiceOpen;
  const chatLbOpen = !!mgb.fightChatLbOpen;
  const modeOpen = !!mgb.fightModeOpen;
  const moreOpen = !!mgb.fightMoreOpen;
  const hintDismissed = !!mgb.fightHintDismissed;
  const ann = mugenAnnouncerLoad();
  const cp = mgb.daybet.chatPool;
  const clActive = !!(st?.comboLab?.active);
  const dumSt = st?.dummyLab || {};
  const slowOn = !!(st?.slowMo);
  const db = mgb.daybet;
  const betRemSec = db.phase === "betting" && db.betEndsAt ? Math.max(0, Math.ceil((db.betEndsAt - (typeof performance !== "undefined" ? performance.now() : Date.now())) / 1000)) : 0;
  const winTag = arcCleared ? "ARCADE CLEAR" : st && st.matchWinner >= 0 ? (st.matchWinner === 0 ? "P1 WINS MATCH" : st.matchWinner === 1 ? "P2 WINS MATCH" : "DRAW MATCH") : st && st.winner === 2 ? "DOUBLE K.O." : st && st.winner >= 0 ? (st.winner === 0 ? "P1 WINS" : "P2 WINS") : "";
  const k = [mgb.fightMode, mgb.fightCpu, mgb.fightRhythm ? 1 : 0, hb ? 1 : 0, showPad ? 1 : 0, labOn ? 1 : 0, mvOpen ? 1 : 0, reelOpen ? 1 : 0, twOpen ? 1 : 0, brkOpen ? 1 : 0, voiceOpen ? 1 : 0, chatLbOpen ? 1 : 0, modeOpen ? 1 : 0, moreOpen ? 1 : 0, hintDismissed ? 1 : 0, ann.pack, ann.captions ? 1 : 0, ann.clips.size, cp?.totals?.[0] || 0, cp?.totals?.[1] || 0, cp?.wagers?.size || 0, db.odds[0], db.odds[1], clActive ? 1 : 0, slowOn ? 1 : 0, st?.comboLab?.stepIdx || 0, dumSt.recActive ? 1 : 0, dumSt.playActive ? 1 : 0, dumSt.frameCount || 0, dumSt.reversal || "off", stageClr ? 1 : 0, st?.round || 1, winsStr, st?.arcade?.stageIdx || 0, winTag, f0?.hp ?? 1000, f1?.hp ?? 1000, db.phase, db.pick, db.bucks, db.wager, db.crowdPot || 0, db.tournament?.roundIdx ?? -1, db.tournament?.matchIdx ?? -1, betRemSec, db.matchNo].join("|");
  if(k === mgFightCtrl.hudKey) return;
  mgFightCtrl.hudKey = k;
  const modeB = $("#mgf_mode"), modePop = $("#mgf_mode_pop"), moreB = $("#mgf_more_btn"), morePop = $("#mgf_more_pop"), cpuB = $("#mgf_cpu"), beatB = $("#mgf_beat"), hbB = $("#mgf_hb"), labB = $("#mgf_lab"), reelB = $("#mgf_reel"), reelPop = $("#mgf_reel_pop"), mvB = $("#mgf_moves_btn"), mvPop = $("#mgf_moves_pop"), twB = $("#mgf_twitch"), twPop = $("#mgf_tw_pop"), brkPop = $("#mgf_bracket_pop"), voiceB = $("#mgf_voice"), voicePop = $("#mgf_voice_pop"), chatLbPop = $("#mgf_chat_lb_pop"), nxtB = $("#mgf_next_stage"), padB = $("#mgf_pad_tog"), pad = $("#mgf_pad"), info = $("#mgf_stat"), betEl = $("#mgf_bet"), hintEl = $("#mgf_keys_hint"), postBar = $("#mgf_post_bar");
  if(modeB){
    const lbl = mgb.fightMode === "versus" ? "Mode: VS CPU" : mgb.fightMode === "arcade" ? "Mode: Arcade" : mgb.fightMode === "exhibition" ? "Mode: DayBet!" : mgb.fightMode === "2p" ? "Mode: 2P Local" : "Mode: Training";
    modeB.textContent = lbl + " ▾";
    modeB.classList?.toggle?.("on", modeOpen);
    modeB.setAttribute?.("aria-expanded", modeOpen ? "true" : "false");
  }
  if(modePop){
    modePop.hidden = !modeOpen;
    modePop.querySelectorAll?.("button[data-fmode]")?.forEach?.(btn => {
      btn.classList?.toggle?.("on", btn.getAttribute("data-fmode") === mgb.fightMode);
    });
  }
  if(moreB){
    moreB.classList?.toggle?.("on", moreOpen);
    moreB.setAttribute?.("aria-expanded", moreOpen ? "true" : "false");
  }
  if(morePop) morePop.hidden = !moreOpen;
  if(cpuB){
    cpuB.hidden = mgb.fightMode === "2p" || mgb.fightMode === "arcade" || mgb.fightMode === "exhibition";
    cpuB.textContent = mgb.fightCpu === "guard" ? "CPU: Guard" : mgb.fightCpu === "sparring" ? "CPU: Spar" : "CPU: Stand";
  }
  if(beatB){ beatB.textContent = "Beat Bonus: " + (mgb.fightRhythm ? "ON" : "OFF"); beatB.classList?.toggle?.("on", !!mgb.fightRhythm); }
  if(hbB){ hbB.textContent = "Hitboxes: " + (hb ? "ON" : "OFF"); hbB.classList?.toggle?.("on", hb); }
  if(labB){
    labB.hidden = false;
    labB.textContent = labOn ? "Lab HUD: ON" : "Lab HUD";
    labB.classList?.toggle?.("on", labOn);
  }
  if(reelB){
    reelB.hidden = mgb.fightMode !== "training";
    reelB.classList?.toggle?.("on", reelOpen || clActive);
    reelB.textContent = clActive ? "Reel: LIVE" : "Combo Reel";
  }
  if(postBar){
    const showPost = !!(st && st.matchWinner >= 0 && mgb.fightMode !== "exhibition");
    postBar.hidden = !showPost;
    if(showPost){
      const pLbl = $("#mgf_post_lbl");
      if(pLbl) pLbl.textContent = arcCleared ? `ARCADE CLEAR (${st.arcade?.streak || 0}W)!` : st.matchWinner === 0 ? "P1 WINS MATCH!" : st.matchWinner === 1 ? "P2 WINS MATCH!" : "DOUBLE K.O. DRAW!";
      const pNext = $("#mgf_post_next");
      if(pNext){
        pNext.hidden = !stageClr;
        if(stageClr) pNext.textContent = `Next Stage (${(st.arcade.stageIdx || 0) + 2}/${st.arcade.totalStages}) →`;
      }
    }
  }
  if(hintEl){
    const isMob = typeof innerWidth === "number" && innerWidth <= 600;
    const hideHint = hintDismissed || isMob || !!(st && st.matchWinner >= 0);
    hintEl.hidden = hideHint;
    const ht = $("#mgf_keys_hint_txt");
    if(ht && !hideHint){
      ht.textContent = mgb.fightMode === "2p"
        ? "P1: WASD Move · J Light · K Heavy · L Hyper · U Guard | P2: Arrows Move · 1/2/3/0"
        : mgb.fightMode === "exhibition"
        ? "Exhibition CPU vs CPU · Place your DayBucks above or switch Mode: VS CPU to fight!"
        : "Move: WASD / Arrows · J Light · K Heavy · L Hyper · U Guard · J+K Throw · Enter Rematch";
    }
  }
  if(reelPop){
    reelPop.hidden = !reelOpen || mgb.fightMode !== "training";
    if(!reelPop.hidden){
      const cl = st?.comboLab || mgb.lib?.fightComboTrials?.() || { trials:[] };
      const rKey = [cl.mode, cl.trialIdx, cl.stepIdx, slowOn ? 1 : 0, dumSt.recActive ? 1 : 0, dumSt.playActive ? 1 : 0, dumSt.frameCount || 0, dumSt.reversal || "off", (cl.trials || []).map(t => t.name).join(",")].join("|");
      if(reelPop.getAttribute?.("data-rkey") !== rKey){
        reelPop.setAttribute?.("data-rkey", rKey);
        const prevIo = reelPop.querySelector?.("#mgf_recipe_io")?.value || "";
        reelPop.innerHTML = "";
        const hd = document.createElement("div"); hd.className = "mgf_mv_hd";
        const b = document.createElement("b"); b.textContent = "Desk Combo Lab";
        const clBtn = document.createElement("button"); clBtn.type = "button"; clBtn.textContent = "×";
        clBtn.onclick = ev => { ev?.stopPropagation?.(); mgb.fightReelOpen = false; mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        hd.append(b, clBtn);
        const list = document.createElement("div"); list.className = "mgf_mv_list";
        for(const tr of (cl.trials || [])){
          const row = document.createElement("div"); row.className = "mgf_mv_row";
          const nm = document.createElement("span"); nm.className = "mgf_mv_nm";
          nm.textContent = `${tr.name} (${tr.steps.length} steps)`;
          const actW = document.createElement("span"); actW.className = "mgf_reel_acts";
          const dBtn = document.createElement("button"); dBtn.type = "button"; dBtn.textContent = "▶ Watch";
          dBtn.className = (cl.active && cl.mode === "demo" && cl.trialIdx === tr.idx) ? "on" : "";
          dBtn.onclick = ev => { ev?.stopPropagation?.(); mgb.lib?.fightStartComboDemo?.(tr.idx, { loop:true }); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
          const tBtn = document.createElement("button"); tBtn.type = "button"; tBtn.textContent = "Try";
          tBtn.className = (cl.active && cl.mode === "trial" && cl.trialIdx === tr.idx) ? "on" : "";
          tBtn.onclick = ev => { ev?.stopPropagation?.(); mgb.lib?.fightStartComboTrial?.(tr.idx); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
          actW.append(dBtn, tBtn);
          row.append(nm, actW);
          list.append(row);
        }
        const bar = document.createElement("div"); bar.className = "mgf_reel_bar";
        const sBtn = document.createElement("button"); sBtn.type = "button"; sBtn.textContent = "Slow-Mo: " + (slowOn ? "ON" : "OFF");
        if(slowOn) sBtn.className = "on";
        sBtn.onclick = ev => { ev?.stopPropagation?.(); mgb.lib?.fightSetSlowMo?.(!slowOn); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        const xBtn = document.createElement("button"); xBtn.type = "button"; xBtn.textContent = "Stop Reel";
        xBtn.onclick = ev => { ev?.stopPropagation?.(); mgb.lib?.fightStopComboLab?.(); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        bar.append(sBtn, xBtn);

        const dumBar = document.createElement("div"); dumBar.className = "mgf_reel_bar";
        const recB = document.createElement("button"); recB.type = "button"; recB.id = "mgf_dum_rec";
        recB.textContent = dumSt.recActive ? "■ Stop Rec" : "● Rec Dummy";
        if(dumSt.recActive) recB.className = "on";
        recB.onclick = ev => { ev?.stopPropagation?.(); mgb.lib?.fightDummyRecord?.(); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        const plyB = document.createElement("button"); plyB.type = "button"; plyB.id = "mgf_dum_play";
        plyB.textContent = dumSt.playActive ? "■ Stop Play" : `▶ Play (${dumSt.frameCount || 0})`;
        plyB.disabled = !dumSt.playActive && !(dumSt.frameCount > 0);
        if(dumSt.playActive) plyB.className = "on";
        plyB.onclick = ev => { ev?.stopPropagation?.(); mgb.lib?.fightDummyPlay?.(); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        const revB = document.createElement("button"); revB.type = "button"; revB.id = "mgf_dum_rev";
        revB.textContent = "Rev: " + String(dumSt.reversal || "off").toUpperCase();
        if(dumSt.reversal && dumSt.reversal !== "off") revB.className = "on";
        revB.onclick = ev => { ev?.stopPropagation?.(); mgb.lib?.fightDummyReversal?.(); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        dumBar.append(recB, plyB, revB);

        const ioBox = document.createElement("div"); ioBox.className = "mgf_recipe_box";
        const ioTxt = document.createElement("textarea"); ioTxt.id = "mgf_recipe_io";
        ioTxt.rows = 2;
        ioTxt.placeholder = "Combo Recipe JSON (Export or Paste to Import)...";
        ioTxt.value = prevIo;
        const ioActs = document.createElement("div"); ioActs.className = "mgf_reel_bar";
        const expB = document.createElement("button"); expB.type = "button"; expB.id = "mgf_rec_exp"; expB.textContent = "Export JSON";
        expB.onclick = ev => {
          ev?.stopPropagation?.();
          const j = mgb.lib?.fightExportComboRecipe?.(cl.trialIdx);
          if(j){ ioTxt.value = j; if(typeof flash === "function") flash("Exported Desk Combo Recipe JSON"); }
        };
        const impB = document.createElement("button"); impB.type = "button"; impB.id = "mgf_rec_imp"; impB.textContent = "Apply JSON";
        impB.onclick = ev => {
          ev?.stopPropagation?.();
          const r = mgb.lib?.fightImportComboRecipe?.(ioTxt.value.trim());
          if(r?.ok){ mgFightCtrl.hudKey = ""; mugenFightSyncHud(); if(typeof flash === "function") flash("Loaded Recipe: " + r.name); }
          else if(typeof flash === "function") flash("Invalid Recipe JSON (" + (r?.error || "error") + ")", true);
        };
        ioActs.append(expB, impB);
        ioBox.append(ioTxt, ioActs);

        reelPop.append(hd, list, bar, dumBar, ioBox);
      }
    }
  }
  if(betEl){
    betEl.hidden = mgb.fightMode !== "exhibition";
    if(!betEl.hidden){
      const bp1 = $("#mgf_bet_p1"), bp2 = $("#mgf_bet_p2"), bBal = $("#mgf_bet_bal"), bPh = $("#mgf_bet_phase"), bGo = $("#mgf_bet_go"), bNxt = $("#mgf_bet_next"), bTrn = $("#mgf_bet_tourn"), bBrk = $("#mgf_bet_brk"), bTck = $("#mgf_bet_ticker");
      const n0 = f0?.name || "P1", n1 = f1?.name || "P2";
      const r0 = db.records?.[mgb.cast[0]?.id || ""] || { w:0, l:0 };
      const r1 = db.records?.[mgb.cast[1]?.id || ""] || { w:0, l:0 };
      if(bp1){ bp1.textContent = `BET P1 ${n0} (${r0.w || 0}-${r0.l || 0}) · ${db.archetypes[0].toUpperCase()} (${db.odds[0]}x)`; bp1.classList.toggle("on", db.pick === 0); bp1.disabled = db.phase !== "betting"; }
      if(bp2){ bp2.textContent = `BET P2 ${n1} (${r1.w || 0}-${r1.l || 0}) · ${db.archetypes[1].toUpperCase()} (${db.odds[1]}x)`; bp2.classList.toggle("on", db.pick === 1); bp2.disabled = db.phase !== "betting"; }
      if(bBal) bBal.textContent = `DAYBUCKS $${db.bucks}${db.pick >= 0 ? ` · WAGER $${db.wager}` : ""}${db.crowdPot > 0 ? ` · POT +$${db.crowdPot}` : ""}`;
      if(bPh) bPh.textContent = db.phase === "betting" ? `OPEN ${betRemSec}s` : db.phase === "payout" ? "SETTLED" : "LIVE";
      if(bGo) bGo.hidden = db.phase !== "betting";
      if(bNxt) bNxt.hidden = db.phase === "betting";
      if(bTrn) bTrn.classList?.toggle?.("on", !!(db.tournament && db.tournament.active));
      if(bBrk){ bBrk.hidden = !db.tournament; bBrk.classList?.toggle?.("on", brkOpen); }
      if(bTck) bTck.textContent = db.ticker || "DAYBET! EXHIBITION";
      betEl.querySelectorAll("button[data-w]").forEach(wb => {
        const val = wb.getAttribute("data-w") === "all" ? db.bucks : parseInt(wb.getAttribute("data-w"), 10);
        wb.classList.toggle("on", val === db.wager || (wb.getAttribute("data-w") === "all" && db.wager === db.bucks));
        wb.disabled = db.phase !== "betting";
      });
      const poolEl = $("#mgf_bet_pool"), cBtn = $("#mgf_bet_chat_btn");
      const t0 = cp?.totals?.[0] || 0, t1 = cp?.totals?.[1] || 0, tSum = t0 + t1;
      const pct0 = tSum > 0 ? Math.round((t0 * 100) / tSum) : 50;
      const bettors = (cp?.counts?.[0] || 0) + (cp?.counts?.[1] || 0);
      const twActive = typeof twitchShow === "object" && !!twitchShow?.isActive?.();
      if(poolEl){
        poolEl.hidden = !(tSum > 0 || twActive);
        const b1 = poolEl.querySelector(".mgf_pool_p1"), b2 = poolEl.querySelector(".mgf_pool_p2"), lb = poolEl.querySelector(".mgf_pool_lbl");
        if(b1) b1.style.width = pct0 + "%";
        if(b2) b2.style.width = (100 - pct0) + "%";
        if(lb) lb.textContent = tSum > 0
          ? `CHAT POOL $${tSum} · P1 ${pct0}% ($${t0}) / P2 ${100 - pct0}% ($${t1}) · !bet p1 <$>`
          : `TWITCH PREDICTIONS: Type !bet p1 250 or !bet p2 250 in chat`;
      }
      if(cBtn){
        cBtn.textContent = `Chat Bets (${bettors})`;
        cBtn.classList?.toggle?.("on", chatLbOpen);
      }
    }
  }
  if(chatLbPop){
    chatLbPop.hidden = !chatLbOpen || mgb.fightMode !== "exhibition";
    if(!chatLbPop.hidden){
      mugenDayBetLoadChatWallets();
      const lbKey = [cp?.wagers?.size || 0, cp?.totals?.[0] || 0, cp?.totals?.[1] || 0, Object.keys(cp?.wallets || {}).length, db.phase, (cp?.lastWinners || []).length].join(":");
      if(chatLbPop.getAttribute?.("data-lbkey") !== lbKey){
        chatLbPop.setAttribute?.("data-lbkey", lbKey);
        chatLbPop.innerHTML = "";
        const hd = document.createElement("div"); hd.className = "mgf_mv_hd";
        const tt = document.createElement("b"); tt.textContent = `Twitch !bet Pool & Chat Leaderboard`;
        const cl = document.createElement("button"); cl.type = "button"; cl.textContent = "×";
        cl.onclick = ev => { ev?.stopPropagation?.(); mgb.fightChatLbOpen = false; mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        hd.append(tt, cl);
        const list = document.createElement("div"); list.className = "mgf_mv_list";
        if(cp?.wagers?.size){
          for(const w of [...cp.wagers.values()].slice(0, 8)){
            const row = document.createElement("div"); row.className = "mgf_mv_row mgf_lb_row";
            const nm = document.createElement("span"); nm.className = "mgf_mv_nm"; nm.textContent = `${w.name} -> P${w.side + 1}`;
            const cd = document.createElement("code"); cd.textContent = `$${w.amount}`;
            row.append(nm, cd); list.append(row);
          }
        }
        const topWallets = Object.values(cp?.wallets || {}).sort((a, b) => b.bucks - a.bucks).slice(0, 6);
        if(topWallets.length){
          const sLbl = document.createElement("div"); sLbl.className = "mgf_brk_rlbl"; sLbl.textContent = "TOP CHAT DAYBUCKS";
          list.append(sLbl);
          for(const tw of topWallets){
            const row = document.createElement("div"); row.className = "mgf_mv_row mgf_lb_row";
            const nm = document.createElement("span"); nm.className = "mgf_mv_nm"; nm.textContent = `${tw.name} (${tw.wins || 0}W)`;
            const cd = document.createElement("code"); cd.textContent = `$${tw.bucks}`;
            row.append(nm, cd); list.append(row);
          }
        }
        if(!list.children.length){
          const emp = document.createElement("div"); emp.className = "mgf_mv_row";
          emp.textContent = "No !bet entries yet — use Twitch chat (!bet p1 250) or Simulator!";
          list.append(emp);
        }
        chatLbPop.append(hd, list);
      }
    }
  }
  if(brkPop){
    brkPop.hidden = !brkOpen || !db.tournament || mgb.fightMode !== "exhibition";
    if(!brkPop.hidden && db.tournament){
      const trn = db.tournament;
      const bKey = [trn.roundIdx, trn.matchIdx, trn.champion?.name || "", trn.rounds.map(r => r.map(m => `${m.p1?.name || "-"}:${m.p2?.name || "-"}:${m.winner}`).join(",")).join("|")].join("#");
      if(brkPop.getAttribute?.("data-bkey") !== bKey){
        brkPop.setAttribute?.("data-bkey", bKey);
        brkPop.innerHTML = "";
        const bhd = document.createElement("div"); bhd.className = "mgf_mv_hd";
        const btt = document.createElement("b"); btt.textContent = trn.champion ? `🏆 CHAMPION: ${trn.champion.name.toUpperCase()}` : `TOP-8 TOURNAMENT (${trn.roundNames[trn.roundIdx]})`;
        const bcl = document.createElement("button"); bcl.type = "button"; bcl.textContent = "×";
        bcl.onclick = ev => { ev?.stopPropagation?.(); mgb.fightBracketOpen = false; mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        bhd.append(btt, bcl);
        const grid = document.createElement("div"); grid.className = "mgf_brk_grid";
        trn.rounds.forEach((rnd, ri) => {
          const col = document.createElement("div"); col.className = "mgf_brk_col";
          const rLbl = document.createElement("div"); rLbl.className = "mgf_brk_rlbl";
          rLbl.textContent = trn.roundNames[ri] || `R${ri + 1}`;
          col.append(rLbl);
          rnd.forEach((m, mi) => {
            const card = document.createElement("div");
            card.className = "mgf_brk_match" + (ri === trn.roundIdx && mi === trn.matchIdx && trn.active ? " cur" : "");
            const p1n = m.p1 ? m.p1.name : "TBD", p2n = m.p2 ? m.p2.name : "TBD";
            const d1 = document.createElement("div"); d1.className = m.winner === 0 ? "win" : ""; d1.textContent = `#${m.p1?.seed || "?"} ${p1n}`;
            const d2 = document.createElement("div"); d2.className = m.winner === 1 ? "win" : ""; d2.textContent = `#${m.p2?.seed || "?"} ${p2n}`;
            card.append(d1, d2);
            col.append(card);
          });
          grid.append(col);
        });
        brkPop.append(bhd, grid);
      }
    }
  }
  if(voiceB) voiceB.classList?.toggle?.("on", voiceOpen || ann.pack !== "motif");
  if(voicePop){
    voicePop.hidden = !voiceOpen;
    if(voiceOpen){
      const vKey = [ann.pack, ann.captions ? 1 : 0, ann.clips.size, ann.lastCaption].join("|");
      if(voicePop.getAttribute?.("data-vkey") !== vKey){
        voicePop.setAttribute?.("data-vkey", vKey);
        voicePop.innerHTML = "";
        const hd = document.createElement("div"); hd.className = "mgf_mv_hd";
        const b = document.createElement("b"); b.textContent = "Announcer & Local Soundbank";
        const cl = document.createElement("button"); cl.type = "button"; cl.textContent = "×";
        cl.onclick = ev => { ev?.stopPropagation?.(); mgb.fightVoiceOpen = false; mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        hd.append(b, cl);
        const packRow = document.createElement("div"); packRow.className = "mgf_reel_bar";
        for(const [id, lbl] of [["motif", "Motif .snd"], ["arcade_hype", "Arcade Hype"], ["retro_fm", "Retro FM"]]){
          const pb = document.createElement("button"); pb.type = "button"; pb.textContent = lbl;
          if(ann.pack === id) pb.className = "on";
          pb.onclick = ev => { ev?.stopPropagation?.(); mugenAnnouncerSetPack(id); };
          packRow.append(pb);
        }
        for(const cpNm of ann.customPacks){
          const pb = document.createElement("button"); pb.type = "button"; pb.textContent = "Custom: " + cpNm;
          if(ann.pack === "custom:" + cpNm) pb.className = "on";
          pb.onclick = ev => { ev?.stopPropagation?.(); mugenAnnouncerSetPack("custom:" + cpNm); };
          packRow.append(pb);
        }
        const utilRow = document.createElement("div"); utilRow.className = "mgf_reel_bar";
        const upB = document.createElement("button"); upB.type = "button"; upB.id = "mgf_voice_up"; upB.textContent = "Upload WAV/MP3...";
        upB.onclick = ev => {
          ev?.stopPropagation?.();
          const inp = Object.assign(document.createElement("input"), { type:"file", multiple:true, accept:"audio/*,.wav,.mp3,.ogg,.opus,.m4a,.flac,.aac,.webm" });
          inp.onchange = async () => { await mugenAnnouncerImportFiles(inp.files, "auto", "hud"); inp.value = ""; };
          inp.click();
        };
        const capB = document.createElement("button"); capB.type = "button"; capB.id = "mgf_voice_cap";
        capB.textContent = "Captions: " + (ann.captions ? "ON" : "OFF");
        if(ann.captions) capB.className = "on";
        capB.onclick = ev => { ev?.stopPropagation?.(); ann.captions = !ann.captions; mugenAnnouncerSavePref(); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        const tstB = document.createElement("button"); tstB.type = "button"; tstB.id = "mgf_voice_test"; tstB.textContent = "▶ Test Call";
        tstB.onclick = ev => { ev?.stopPropagation?.(); mugenAnnouncerTest("fight"); };
        utilRow.append(upB, capB, tstB);
        const ftr = document.createElement("div"); ftr.className = "mgf_mv_ftr";
        ftr.textContent = ann.clips.size ? `${ann.clips.size} custom clip(s): ${[...ann.clips.keys()].join(", ")}` : (ann.lastCaption || "Upload local WAV/MP3/OGG clips named round1/fight/ko/upset or use built-in voice packs.");
        voicePop.append(hd, packRow, utilRow, ftr);
      }
    }
  }
  if(twB) twB.classList?.toggle?.("on", twOpen || (typeof twitchShow === "object" && twitchShow?.isActive?.()));
  if(twPop) twPop.hidden = !twOpen;
  if(mvB){ mvB.classList?.toggle?.("on", mvOpen); }
  if(mvPop){
    mvPop.hidden = !mvOpen;
    if(mvOpen){
      const cs = mgb.lib?.charState?.() || [];
      const cmds = (cs[0] && Array.isArray(cs[0].commands)) ? cs[0].commands : [];
      const mvKey = `${mgb.fightMode}:${cs[0]?.id || "p1"}:${cmds.map(c => c.name + ":" + c.notation).join("|")}`;
      if(mvPop.getAttribute?.("data-mvkey") !== mvKey){
        mvPop.setAttribute?.("data-mvkey", mvKey);
        mvPop.innerHTML = "";
        const hd = document.createElement("div");
        hd.className = "mgf_mv_hd";
        const ttl = document.createElement("b");
        ttl.textContent = (cs[0]?.name || "Player 1") + " Controls & Command List";
        const cl = document.createElement("button");
        cl.type = "button";
        cl.textContent = "×";
        cl.setAttribute?.("aria-label", "Close moves");
        cl.onclick = ev => { ev?.stopPropagation?.(); mgb.fightMovesOpen = false; mgFightCtrl.hudKey = ""; mugenFightSyncHud(); };
        hd.append(ttl, cl);
        const ctrlBox = document.createElement("div");
        ctrlBox.className = "mgf_mv_ctrl";
        ctrlBox.textContent = mgb.fightMode === "2p" ? "P1: A/D Move · W Jump · S Crouch · J Light · K Heavy · L Hyper · U Guard | P2: Arrows Move · 1/2/3/0" : "Move: WASD / Arrows · W/↑ Jump · S/↓ Crouch · J Light · K Heavy · L Hyper · U Guard";
        mvPop.append(hd, ctrlBox);
        const list = document.createElement("div");
        list.className = "mgf_mv_list";
        if(cmds.length){
          for(const c of cmds){
            const row = document.createElement("div");
            row.className = "mgf_mv_row";
            const nm = document.createElement("span");
            nm.className = "mgf_mv_nm";
            nm.textContent = c.name;
            const nt = document.createElement("code");
            nt.textContent = c.notation;
            row.append(nm, nt);
            list.append(row);
          }
        } else {
          const emp = document.createElement("div");
          emp.className = "mgf_mv_row";
          emp.textContent = "QCF (↓↘→ + J/K) · DP (→↓↘ + J/K) · Dash (→→ / ←←)";
          list.append(emp);
        }
        const ftr = document.createElement("div");
        ftr.className = "mgf_mv_ftr";
        ftr.textContent = "J→K→Special Cancel · J+K Throw · Tap U/Shift Parry · ↓+K Sweep · Enter Rematch";
        mvPop.append(list, ftr);
      }
    }
  }
  if(nxtB){
    nxtB.hidden = !stageClr;
    if(stageClr) nxtB.textContent = `Next Stage (${(st.arcade.stageIdx || 0) + 2}/${st.arcade.totalStages}) →`;
  }
  if(padB){ padB.textContent = showPad ? "Pad: ON" : "Pad"; padB.classList?.toggle?.("on", showPad); }
  if(pad) pad.hidden = !showPad;
  if(info && f0 && f1){
    if(arcCleared) info.textContent = `ARCADE CLEAR! (${st.arcade.streak}W)`;
    else if(st?.matchWinner >= 0) info.textContent = `${st.matchWinner === 0 ? "P1" : "P2"} WINS MATCH · Reset`;
    else if(winTag) info.textContent = `RD ${st.round} · ${winTag}`;
    else if(mgb.fightMode === "training") info.textContent = `P1 ${f0.hp}/${f0.maxHp} · P2 ${f1.hp}/${f1.maxHp}`;
    else info.textContent = `RD ${st?.round || 1} (${winsStr}) · ${f0.hp} vs ${f1.hp}`;
  }
}
async function mugenFightEnter(opts){
  const o = opts && typeof opts === "object" ? opts : {};
  if(typeof document === "undefined") return false;
  if($("#setup")?.classList?.contains?.("show") && typeof closeSetupModal === "function") closeSetupModal();
  if(typeof idle === "boolean" && idle && typeof idleSet === "function") idleSet(false);
  if(!mgb.fightOn) mgb.fightPrevWall = !!wall;
  if(!mgb.on) await bgUse("mugen", mgb.name || (mgb.list[0] || ("demo:" + MUGEN_DEMO_STAGES[0].id)));
  await mugenEnsureCast();
  if(!mgb.lib || typeof mgb.lib.fightStart !== "function") return false;
  if(o.mode && ["training", "versus", "2p", "arcade", "exhibition"].includes(o.mode)) mgb.fightMode = o.mode;
  if(o.cpuMode && ["stand", "guard", "sparring", "p2"].includes(o.cpuMode)) mgb.fightCpu = o.cpuMode;
  if("rhythmBonus" in o && o.rhythmBonus !== undefined) mgb.fightRhythm = !!o.rhythmBonus;
  if("trainingHud" in o && o.trainingHud !== undefined) mgb.fightLabHud = !!o.trainingHud;
  mgb.fightMovesOpen = false;
  mgb.fightReelOpen = false;
  mgb.fightBracketOpen = false;
  mgb.fightModeOpen = false;
  mgb.fightMoreOpen = false;
  mgb.fightVoiceOpen = false;
  mgb.fightTwOpen = false;
  mgb.fightChatLbOpen = false;
  if(!mgb.fightOn) mgb._preFightMotif = mgb.motifStyle;
  if(mgb.motifStyle === "off") await mugenSetMotifStyle("cps2", true);
  mgb.fightOn = true;
  document.body?.classList?.add?.("mgfight", "mgbg");
  document.body?.classList?.remove?.("wall");
  mgb.lib.fightStart({
    mode:mgb.fightMode, cpuMode:mgb.fightCpu, rhythmBonus:mgb.fightRhythm,
    trainingHud:mgb.fightLabHud, intro:mgb.fightMode !== "training", liveUi:true,
    roundsToWin:o.roundsToWin, exhibition:o.exhibition,
    arcadeQueue:o.arcadeQueue, arcadeStageIdx:o.arcadeStageIdx, arcadeStreak:o.arcadeStreak
  });
  if(o.vs && mgb.vsIntro) mgb.lib.triggerVsSplash?.();

  let hud = $("#mgf_hud");
  const host = $("#wall") || document.body;
  if(!hud && host && typeof document.createElement === "function"){
    hud = document.createElement("div");
    hud.id = "mgf_hud";
    hud.innerHTML = `<div class="mgf_moves_pop" id="mgf_moves_pop" hidden role="dialog" aria-label="Fighter Move List"></div>
    <div class="mgf_moves_pop" id="mgf_reel_pop" hidden role="dialog" aria-label="Desk Combo Lab"></div>
    <div class="mgf_moves_pop mgf_brk_pop" id="mgf_bracket_pop" hidden role="dialog" aria-label="Top-8 Tournament Bracket"></div>
    <div class="mgf_moves_pop" id="mgf_voice_pop" hidden role="dialog" aria-label="Announcer Soundbank"></div>
    <div class="mgf_moves_pop" id="mgf_chat_lb_pop" hidden role="dialog" aria-label="Twitch Chat Predictions Leaderboard"></div>
    <div class="mgf_tw_pop" id="mgf_tw_pop" hidden role="dialog" aria-label="Twitch Channel Points Controls"></div>
    <div class="mgf_pop_menu" id="mgf_mode_pop" hidden role="dialog" aria-label="DayFight Mode Selector">
      <div class="mgf_mv_hd"><b>Choose Fight Mode</b><button type="button" id="mgf_mode_close" aria-label="Close modes">×</button></div>
      <div class="mgf_mode_list">
        <button type="button" class="mgf_mode_item" data-fmode="versus"><b>VS CPU</b><span>First-to-2 match vs AI</span></button>
        <button type="button" class="mgf_mode_item" data-fmode="arcade"><b>Arcade Ladder</b><span>Best-of-3 ladder across roster</span></button>
        <button type="button" class="mgf_mode_item" data-fmode="2p"><b>2P Local Versus</b><span>Shared keyboard P1 vs P2</span></button>
        <button type="button" class="mgf_mode_item" data-fmode="training"><b>Training &amp; Combo Lab</b><span>Dummy recorder &amp; trials</span></button>
        <button type="button" class="mgf_mode_item" data-fmode="exhibition"><b>DayBet! Exhibition</b><span>Watch CPU vs CPU &amp; wager</span></button>
      </div>
    </div>
    <div class="mgf_pop_menu" id="mgf_more_pop" hidden role="dialog" aria-label="DayFight Options">
      <div class="mgf_mv_hd"><b>Arena Options &amp; Extras</b><button type="button" id="mgf_more_close" aria-label="Close options">×</button></div>
      <div class="mgf_opt_grid">
        <button type="button" id="mgf_beat">Beat Bonus: ON</button>
        <button type="button" id="mgf_hb">Hitboxes: OFF</button>
        <button type="button" id="mgf_lab">Lab HUD</button>
        <button type="button" id="mgf_reel">Combo Reel</button>
        <button type="button" id="mgf_voice">Voice</button>
        <button type="button" id="mgf_cutscene">Scene</button>
        <button type="button" id="mgf_twitch">Twitch</button>
        <button type="button" id="mgf_pad_tog">Pad</button>
        <button type="button" id="mgf_studio">Studio...</button>
      </div>
    </div>
    <div class="mgf_post_bar" id="mgf_post_bar" hidden>
      <b id="mgf_post_lbl">MATCH COMPLETE</b>
      <button type="button" id="mgf_post_rematch" class="on">Rematch [Enter]</button>
      <button type="button" id="mgf_post_next" hidden>Next Stage →</button>
      <button type="button" id="mgf_post_select">Change Fighters</button>
      <button type="button" id="mgf_post_exit">Exit Arena</button>
    </div>
    <div class="mgf_keys_hint" id="mgf_keys_hint"><span id="mgf_keys_hint_txt">Move: WASD / Arrows · J Light · K Heavy · L Hyper · U Guard</span><button type="button" id="mgf_hint_close" aria-label="Hide control hint">×</button></div>
    <div class="mgf_bet" id="mgf_bet" hidden role="region" aria-label="DayBet Exhibition Panel">
      <div class="mgf_bet_row">
        <b class="mgf_bet_logo">DAYBET!</b>
        <span class="mgf_bet_bal" id="mgf_bet_bal">DAYBUCKS $1000</span>
        <span class="mgf_bet_ph" id="mgf_bet_phase">OPEN</span>
        <div class="mgf_bet_wagers">
          <button type="button" data-w="100">$100</button>
          <button type="button" data-w="250">$250</button>
          <button type="button" data-w="all">ALL-IN</button>
        </div>
        <button type="button" id="mgf_bet_go" class="mgf_next">Fight Now</button>
        <button type="button" id="mgf_bet_next">Next Match →</button>
        <button type="button" id="mgf_bet_tourn">🏆 Top-8</button>
        <button type="button" id="mgf_bet_brk" hidden>Bracket</button>
        <button type="button" id="mgf_bet_chat_btn">Chat Bets (0)</button>
      </div>
      <div class="mgf_bet_picks">
        <button type="button" id="mgf_bet_p1" class="p1">BET P1</button>
        <button type="button" id="mgf_bet_p2" class="p2">BET P2</button>
      </div>
      <div id="mgf_bet_pool" class="mgf_bet_pool">
        <div class="mgf_pool_bar"><span class="mgf_pool_p1" style="width:50%"></span><span class="mgf_pool_p2" style="width:50%"></span></div>
        <div class="mgf_pool_lbl">TWITCH PREDICTIONS: Type !bet p1 250 or !bet p2 250 in chat</div>
      </div>
      <div class="mgf_bet_ticker" id="mgf_bet_ticker">DAYBET! EXHIBITION LIVE</div>
    </div>
    <div class="mgf_pad" id="mgf_pad" hidden>
      <div class="mgf_dpad" role="group" aria-label="Fighter movement">
        <button type="button" class="mgf_act" data-fk="l" aria-label="Move left">◀</button>
        <div class="mgf_ud">
          <button type="button" class="mgf_act" data-fk="u" aria-label="Jump">▲</button>
          <button type="button" class="mgf_act" data-fk="d" aria-label="Crouch">▼</button>
        </div>
        <button type="button" class="mgf_act" data-fk="r" aria-label="Move right">▶</button>
      </div>
      <div class="mgf_btns" role="group" aria-label="Fighter attacks">
        <button type="button" class="mgf_act" data-fk="lp">LIGHT</button>
        <button type="button" class="mgf_act" data-fk="hp">HEAVY</button>
        <button type="button" class="mgf_act sp" data-fk="sp">HYPER</button>
        <button type="button" class="mgf_act grd" data-fk="grd">GUARD</button>
      </div>
    </div>
    <div class="mgf_bar" id="mgf_bar" role="toolbar" aria-label="DayFight controls">
      <b class="mgf_title">DAYFIGHT!</b>
      <span class="mgf_stat" id="mgf_stat">Ready</span>
      <button type="button" id="mgf_next_stage" class="mgf_next" hidden>Next Stage →</button>
      <button type="button" id="mgf_select">Fighters / Stage</button>
      <button type="button" id="mgf_mode" aria-expanded="false">Mode: VS CPU ▾</button>
      <button type="button" id="mgf_cpu">CPU: Spar</button>
      <button type="button" id="mgf_moves_btn">Controls &amp; Moves</button>
      <button type="button" id="mgf_reset">Rematch</button>
      <button type="button" id="mgf_more_btn" aria-expanded="false">Options ▾</button>
      ${typeof renderVolPillHtml === "function" ? renderVolPillHtml("mgf_vol", { cls:"da_vol_compact", title:"Arena volume", ariaLabel:"Arena volume" }) : ""}
      <button type="button" id="mgf_exit" class="mgf_exit">Exit [Esc]</button>
    </div>`;
    host.append(hud);
  }
  const twPopRoot = $("#mgf_tw_pop");
  if(twPopRoot && typeof twitchMountHostPanel === "function"){
    mgb._twPanel?.unsub?.();
    mgb._twPanel = twitchMountHostPanel(twPopRoot, "dayfight", {
      onRefresh: () => { mgFightCtrl.hudKey = ""; mugenFightSyncHud(); }
    });
    const twPanelEl = twPopRoot.querySelector("#tw_host_panel");
    if(twPanelEl) twPanelEl.hidden = false;
  }
  if(typeof twitchShow === "object" && twitchShow){
    twitchShow.attachGame({
      game:"dayfight",
      roundId:"df:" + Date.now().toString(36),
      onIntent: intent => {
        if(!mgb.fightOn || !mgb.lib) return;
        const B = mgb.lib.MG?.brawler;
        const who = intent.display_name || "Chat";
        if(intent.action === "fight_mod"){
          const mod = String(intent.value || "taunt");
          if(mod === "taunt" && B?.f){
            mgFightCtrl.touch[0].tnt = true;
            mgb.lib.fightSetInput(0, { tnt:true });
            setTimeout(() => { try{ mgFightCtrl.touch[0].tnt = false; if(mgb.fightOn) mgb.lib?.fightSetInput?.(0, { tnt:false }); }catch{} }, 150);
            mgb.lib.showBanner?.(`CP: ${who.toUpperCase()} FORCED TAUNT!`, { kind:"clash", dur:1100 });
          } else if(mod === "meter" && B?.f){
            for(const fi of B.f) fi.superMeter = Math.min(1000, (fi.superMeter || 0) + 500);
            mugenFightSynthSfx("superFlash");
            mgb.lib.showBanner?.(`CP: ${who.toUpperCase()} +500 METER!`, { kind:"super", dur:1200 });
          } else if(mod === "slowmo"){
            mgb.lib.fightSetSlowMo?.(!B?.slowMo);
            mgb.lib.showBanner?.(`CP: SLOW-MO ${mgb.lib.fightState?.()?.slowMo ? "ON" : "OFF"}!`, { kind:"clash", dur:1100 });
          } else if(mod === "pal"){
            for(const sl of [0, 1]){
              const cs = mgb.lib.charState?.()?.[sl];
              const pt = Math.max(1, cs?.palCount || 1);
              const np = ((mgb.cast[sl]?.pal || 0) + 1) % pt;
              mgb.cast[sl] = Object.assign({}, mgb.cast[sl], { pal: np });
              mgb.lib.setCharSlot?.(sl, { palIdx: np });
            }
            mgb.lib.showBanner?.(`CP: ${who.toUpperCase()} SWAPPED PALETTES!`, { kind:"clash", dur:1000 });
          } else if(mod === "combo_reel"){
            mgb.fightMode = "training";
            mgb.lib.fightStartComboDemo?.(2, { loop:true });
          } else if(mod === "sudden_death" && B?.f){
            for(const fi of B.f) fi.hp = Math.max(1, Math.min(fi.hp, 150));
            mugenFightSynthSfx("counter");
            mgb.lib.showBanner?.(`CP: SUDDEN DEATH (150 HP)!`, { kind:"super", dur:1200 });
          } else if(mod === "heal" && B?.f){
            for(const fi of B.f) fi.hp = Math.min(fi.maxHp || 1000, fi.hp + 250);
            mgb.lib.showBanner?.(`CP: ${who.toUpperCase()} HEAL WAVE!`, { kind:"clash", dur:1000 });
          } else if(mod === "stage"){
            const pool = mgb.list.length ? mgb.list : MUGEN_DEMO_STAGES.map(d => "demo:" + d.id);
            if(pool.length > 1){
              const nxt = pool[(pool.indexOf(mgb.name) + 1) % pool.length];
              mugenUse(nxt).catch(() => {});
            }
          }
          mgFightCtrl.hudKey = "";
          mugenFightSyncHud();
          return;
        }
        if(intent.action === "bet_hype" || intent.action === "hype_bonus" || intent.action === "points_gag"){
          const add = intent.action === "points_gag" ? 250 : Math.max(50, Math.min(5000, Number(intent.value) || 250));
          mgb.daybet.crowdPot = Math.min(50000, (mgb.daybet.crowdPot || 0) + add);
          if(intent.action === "points_gag") mgb.daybet.bucks += add;
          if(B?.f) for(const fi of B.f) fi.superMeter = Math.min(1000, (fi.superMeter || 0) + 200);
          mgb.daybet.ticker = `[CHANNEL POINTS] ${who.toUpperCase()} DROPPED +$${add} CROWD POT (POT: $${mgb.daybet.crowdPot})!`;
          mugenFightSynthSfx("upsetSwell");
          mgb.lib.showBanner?.(`CP: +$${add} CROWD HYPE!`, { kind:"super", dur:1200 });
          mgFightCtrl.hudKey = "";
          mugenFightSyncHud();
          return;
        }
        if(intent.action === "fighter"){
          const pf = typeof twitchParseFighterAction === "function" ? twitchParseFighterAction(intent.value) : { kind:"clash", slot:"both" };
          if(pf.kind === "pal"){
            for(const sl of [0, 1]){
              const cs = mgb.lib.charState?.()?.[sl];
              const pt = Math.max(1, cs?.palCount || 1);
              mgb.lib.setCharSlot?.(sl, { palIdx: ((cs?.palIdx || 0) + 1) % pt });
            }
          } else if(pf.kind === "taunt"){
            const sl = pf.slot === 1 ? 1 : 0;
            mgFightCtrl.touch[sl].tnt = true;
            mgb.lib.fightSetInput(sl, { tnt:true });
            setTimeout(() => { try{ mgFightCtrl.touch[sl].tnt = false; if(mgb.fightOn) mgb.lib?.fightSetInput?.(sl, { tnt:false }); }catch{} }, 150);
          } else {
            const sl = pf.slot === 1 ? 1 : 0;
            mgFightCtrl.touch[sl].sp = true;
            mgb.lib.fightSetInput(sl, { sp:true });
            setTimeout(() => { try{ mgFightCtrl.touch[sl].sp = false; if(mgb.fightOn) mgb.lib?.fightSetInput?.(sl, { sp:false }); }catch{} }, 150);
          }
          return;
        }
        if(intent.action === "chat_bet" && intent.value){
          mugenDayBetPlaceChat(intent.user_id, who, intent.value.side, intent.value.amount, intent.value.allIn);
          return;
        }
        if(intent.action === "sfx_callout"){
          mugenFightSynthSfx("upsetSwell");
          mgb.lib.showBanner?.(`CP SHOUTOUT: ${who.toUpperCase()}!`, { kind:"clash", dur:1000 });
        } else if(intent.action === "backdrop" && typeof twitchResolveBackdrop === "function"){
          const bd = twitchResolveBackdrop(intent.value);
          if(bd?.kind === "mugen" && bd.arg) mugenUse(bd.arg).catch(() => {});
        }
      }
    });
  }
  mgFightCtrl.cleanup?.();
  mgFightCtrl.held.clear();
  for(const k of Object.keys(mgFightCtrl.touch[0])){ mgFightCtrl.touch[0][k] = false; mgFightCtrl.touch[1][k] = false; }
  mgFightCtrl.hudKey = "";
  const closeOtherPops = keep => {
    if(keep !== "moves") mgb.fightMovesOpen = false;
    if(keep !== "reel") mgb.fightReelOpen = false;
    if(keep !== "tw") mgb.fightTwOpen = false;
    if(keep !== "voice") mgb.fightVoiceOpen = false;
    if(keep !== "chat") mgb.fightChatLbOpen = false;
    if(keep !== "brk") mgb.fightBracketOpen = false;
    if(keep !== "mode") mgb.fightModeOpen = false;
    if(keep !== "more") mgb.fightMoreOpen = false;
  };
  const wireBtn = (sel, fn) => { const b = $(sel); if(b) b.onclick = ev => { ev?.stopPropagation?.(); fn(ev); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); }; };
  wireBtn("#mgf_next_stage", () => { mugenFightNextArcadeStage(); });
  wireBtn("#mgf_select", () => { closeOtherPops(""); mugenArcadeSelectOpen(); });
  wireBtn("#mgf_mode", () => {
    mgb.fightModeOpen = !mgb.fightModeOpen;
    if(mgb.fightModeOpen) closeOtherPops("mode");
  });
  wireBtn("#mgf_mode_close", () => { mgb.fightModeOpen = false; });
  $("#mgf_mode_pop")?.querySelectorAll?.("button[data-fmode]")?.forEach?.(btn => {
    btn.onclick = ev => {
      ev?.stopPropagation?.();
      const nextMode = btn.getAttribute("data-fmode");
      mgb.fightModeOpen = false;
      if(nextMode === "arcade"){
        mugenStartArcade();
        return;
      }
      if(nextMode === "exhibition"){
        mugenStartDayBet();
        return;
      }
      mgb.fightMode = nextMode;
      if(mgb.fightMode === "versus" && mgb.fightCpu === "p2") mgb.fightCpu = "sparring";
      else if(mgb.fightMode === "training" && mgb.fightCpu === "p2") mgb.fightCpu = "stand";
      mgb.lib?.fightSetMode?.(mgb.fightMode);
      mgb.lib?.fightSetCpu?.(mgb.fightMode === "2p" ? "p2" : mgb.fightCpu);
      mgFightCtrl.hudKey = "";
      mugenFightSyncHud();
    };
  });
  wireBtn("#mgf_more_btn", () => {
    mgb.fightMoreOpen = !mgb.fightMoreOpen;
    if(mgb.fightMoreOpen) closeOtherPops("more");
  });
  wireBtn("#mgf_more_close", () => { mgb.fightMoreOpen = false; });
  wireBtn("#mgf_hint_close", () => { mgb.fightHintDismissed = true; });
  wireBtn("#mgf_post_rematch", () => { closeOtherPops(""); mgb.lib?.fightReset?.(); });
  wireBtn("#mgf_post_next", () => { closeOtherPops(""); mugenFightNextArcadeStage(); });
  wireBtn("#mgf_post_select", () => { closeOtherPops(""); mugenArcadeSelectOpen(); });
  wireBtn("#mgf_post_exit", () => { mugenFightExit(); });
  wireBtn("#mgf_cpu", () => {
    const order = ["stand", "guard", "sparring"];
    mgb.fightCpu = order[(order.indexOf(mgb.fightCpu) + 1) % order.length];
    mgb.lib?.fightSetCpu?.(mgb.fightCpu);
  });
  wireBtn("#mgf_beat", () => {
    mgb.fightRhythm = !mgb.fightRhythm;
    mgb.lib?.fightSetRhythm?.(mgb.fightRhythm);
  });
  wireBtn("#mgf_hb", () => {
    const cur = !!mgb.lib?.MG?.guides?.hitboxes;
    mgb.lib?.setGuides?.({ hitboxes:!cur });
  });
  wireBtn("#mgf_lab", () => {
    mgb.fightLabHud = !mgb.fightLabHud;
    mgb.lib?.fightSetTrainingHud?.(mgb.fightLabHud);
  });
  wireBtn("#mgf_reel", () => {
    mgb.fightReelOpen = !mgb.fightReelOpen;
    if(mgb.fightReelOpen) closeOtherPops("reel");
  });
  wireBtn("#mgf_moves_btn", () => {
    mgb.fightMovesOpen = !mgb.fightMovesOpen;
    if(mgb.fightMovesOpen) closeOtherPops("moves");
  });
  wireBtn("#mgf_voice", () => {
    mgb.fightVoiceOpen = !mgb.fightVoiceOpen;
    if(mgb.fightVoiceOpen) closeOtherPops("voice");
  });
  wireBtn("#mgf_cutscene", () => {
    mgb.fightMoreOpen = false;
    const cs = mgb.lib?.cutsceneState?.();
    if(cs && cs.active){ mgb.lib.dismissCutscene?.(); return; }
    const st = mgb.lib?.fightState?.();
    if(st && st.matchWinner >= 0) mgb.lib?.triggerCutscene?.({ kind:st.arcade?.cleared ? "arcade_clear" : "victory", winner:st.matchWinner });
    else mgb.lib?.triggerCutscene?.({ kind:"rival" });
  });
  wireBtn("#mgf_twitch", () => {
    mgb.fightTwOpen = !mgb.fightTwOpen;
    if(mgb.fightTwOpen) closeOtherPops("tw");
  });
  wireBtn("#mgf_bet_p1", () => { mugenDayBetPlace(0); });
  wireBtn("#mgf_bet_p2", () => { mugenDayBetPlace(1); });
  wireBtn("#mgf_bet_go", () => { mugenDayBetLockFight(); });
  wireBtn("#mgf_bet_next", () => { mugenStartDayBet({ clearTournament: !(mgb.daybet.tournament && mgb.daybet.tournament.active) }); });
  wireBtn("#mgf_bet_tourn", () => { mugenStartDayBetTournament(); });
  wireBtn("#mgf_bet_brk", () => { mgb.fightBracketOpen = !mgb.fightBracketOpen; if(mgb.fightBracketOpen) mgb.fightChatLbOpen = false; });
  wireBtn("#mgf_bet_chat_btn", () => { mgb.fightChatLbOpen = !mgb.fightChatLbOpen; if(mgb.fightChatLbOpen) closeOtherPops("chat"); });
  $("#mgf_bet")?.querySelectorAll?.("button[data-w]")?.forEach?.(wb => {
    wb.onclick = ev => {
      ev?.stopPropagation?.();
      const raw = wb.getAttribute("data-w");
      const val = raw === "all" ? mgb.daybet.bucks : parseInt(raw, 10);
      mgb.daybet.wager = Math.max(0, Math.min(mgb.daybet.bucks, val || 100));
      mgFightCtrl.hudKey = "";
      mugenFightSyncHud();
    };
  });
  wireBtn("#mgf_pad_tog", () => {
    const cur = mgb.fightShowPad != null ? !!mgb.fightShowPad : (typeof innerWidth === "number" && innerWidth <= 600);
    mgb.fightShowPad = !cur;
  });
  wireBtn("#mgf_reset", () => { closeOtherPops(""); mgb.lib?.fightReset?.(); });
  wireBtn("#mgf_studio", () => { mugenFightExit(); mugenStudioOpen(); });
  wireBtn("#mgf_exit", () => { mugenFightExit(); });
  if(typeof wireVolPill === "function") wireVolPill(hud, "mgf_vol");

  const padEl = $("#mgf_pad");
  const dpadEl = padEl?.querySelector?.(".mgf_dpad");
  const dpadBtns = dpadEl?.querySelectorAll ? [...dpadEl.querySelectorAll("button[data-fk]")] : [];
  const syncDpadCls = () => {
    for(const b of dpadBtns){
      const k = b?.dataset?.fk || b?.getAttribute?.("data-fk");
      if(k) b.classList?.toggle?.("held", !!mgFightCtrl.touch[0][k]);
    }
  };
  const setDpadFromPt = (cx, cy) => {
    const r = typeof dpadEl?.getBoundingClientRect === "function" ? dpadEl.getBoundingClientRect() : null;
    if(!r || r.width < 12 || r.height < 12) return false;
    const nx = ((cx - r.left) / r.width) * 2 - 1;
    const ny = ((cy - r.top) / r.height) * 2 - 1;
    mgFightCtrl.touch[0].l = nx < -0.26;
    mgFightCtrl.touch[0].r = nx > 0.26;
    mgFightCtrl.touch[0].u = ny < -0.26;
    mgFightCtrl.touch[0].d = ny > 0.26;
    syncDpadCls();
    return true;
  };
  const clearDirs = () => {
    mgFightCtrl.dpadPtr = null;
    mgFightCtrl.touch[0].l = false; mgFightCtrl.touch[0].r = false;
    mgFightCtrl.touch[0].u = false; mgFightCtrl.touch[0].d = false;
    syncDpadCls();
  };
  const clearTouch = () => {
    clearDirs();
    for(const k of Object.keys(mgFightCtrl.touch[0])) mgFightCtrl.touch[0][k] = false;
    padEl?.querySelectorAll?.("button[data-fk]")?.forEach?.(b => b.classList?.remove?.("held"));
  };
  if(padEl){
    padEl.onpointerdown = e => {
      if(dpadEl && (dpadEl === e?.target || dpadEl.contains?.(e?.target))){
        e?.preventDefault?.(); e?.stopPropagation?.();
        mgFightCtrl.dpadPtr = e?.pointerId ?? "mouse";
        try{ dpadEl.setPointerCapture?.(e.pointerId); }catch{}
        if(!Number.isFinite(e?.clientX) || !setDpadFromPt(e.clientX, e.clientY)){
          const btn = e?.target?.closest?.("button[data-fk]");
          const fk = btn?.dataset?.fk || btn?.getAttribute?.("data-fk");
          if(fk && fk in mgFightCtrl.touch[0]){ mgFightCtrl.touch[0][fk] = true; syncDpadCls(); }
        }
        return;
      }
      const btn = e?.target?.closest?.("button[data-fk]");
      const fk = btn?.dataset?.fk || btn?.getAttribute?.("data-fk");
      if(fk && fk in mgFightCtrl.touch[0]){ e.preventDefault?.(); e.stopPropagation?.(); mgFightCtrl.touch[0][fk] = true; btn.classList?.add?.("held"); }
    };
    padEl.onpointermove = e => {
      if(mgFightCtrl.dpadPtr == null) return;
      if(e?.pointerId != null && mgFightCtrl.dpadPtr !== "mouse" && e.pointerId !== mgFightCtrl.dpadPtr) return;
      if(Number.isFinite(e?.clientX) && Number.isFinite(e?.clientY)) setDpadFromPt(e.clientX, e.clientY);
    };
    const rel = e => {
      if(mgFightCtrl.dpadPtr != null && (e?.pointerId == null || mgFightCtrl.dpadPtr === "mouse" || e.pointerId === mgFightCtrl.dpadPtr)){
        clearDirs();
      }
      const btn = e?.target?.closest?.("button[data-fk]");
      const fk = btn?.dataset?.fk || btn?.getAttribute?.("data-fk");
      if(fk && fk in mgFightCtrl.touch[0]){ mgFightCtrl.touch[0][fk] = false; btn.classList?.remove?.("held"); }
      else if(!btn && mgFightCtrl.dpadPtr == null) clearTouch();
    };
    padEl.onpointerup = rel; padEl.onpointercancel = clearTouch; padEl.onpointerleave = rel;
  }

  const FIGHT_CODES = new Set(["KeyA","KeyD","KeyW","KeyS","KeyJ","KeyK","KeyL","KeyU","KeyT","KeyZ","KeyX","KeyC","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space","Comma","Period","Slash","Numpad1","Numpad2","Numpad3","Numpad0","ShiftLeft","ShiftRight"]);
  const onKeyDown = e => {
    if(!mgb.fightOn) return;
    if(e.key === "Escape"){
      e.preventDefault?.(); e.stopPropagation?.(); e.stopImmediatePropagation?.();
      if($("#mgf_select_modal")){ mugenArcadeSelectClose(); return; }
      if(mgb.fightModeOpen || mgb.fightMoreOpen || mgb.fightMovesOpen || mgb.fightReelOpen || mgb.fightTwOpen || mgb.fightBracketOpen || mgb.fightVoiceOpen || mgb.fightChatLbOpen){ closeOtherPops(""); mgFightCtrl.hudKey = ""; mugenFightSyncHud(); return; }
      const actCs = mgb.lib?.cutsceneState?.();
      if(actCs && actCs.active){ mgb.lib?.dismissCutscene?.(); return; }
      mugenFightExit();
      return;
    }
    if(typeof isEditableTarget === "function" && isEditableTarget(e.target)) return;
    if(e.code === "Enter"){
      const st = mgb.lib?.fightState?.();
      if(st && st.matchWinner >= 0){
        e.preventDefault?.(); e.stopPropagation?.();
        if(st.arcade?.active && st.arcade.stageClear && !st.arcade.cleared) mugenFightNextArcadeStage();
        else mgb.lib?.fightReset?.();
        mgFightCtrl.hudKey = ""; mugenFightSyncHud();
        return;
      }
    }
    if(e.ctrlKey || e.metaKey || e.altKey) return;
    if(FIGHT_CODES.has(e.code)){ e.preventDefault?.(); e.stopPropagation?.(); mgFightCtrl.held.add(e.code); }
  };
  const onKeyUp = e => {
    mgFightCtrl.held.delete(e.code);
  };
  const onBlur = () => { mgFightCtrl.held.clear(); clearTouch(); };
  if(typeof addEventListener === "function"){
    addEventListener("keydown", onKeyDown, true);
    addEventListener("keyup", onKeyUp, true);
    addEventListener("blur", onBlur);
  }
  mgFightCtrl.cleanup = () => {
    mgFightCtrl.held.clear();
    clearTouch();
    if(typeof removeEventListener === "function"){
      removeEventListener("keydown", onKeyDown, true);
      removeEventListener("keyup", onKeyUp, true);
      removeEventListener("blur", onBlur);
    }
  };
  mgb.at = -1e9;
  mugenTick(typeof performance !== "undefined" ? performance.now() : 0);
  mugenFightSyncHud();
  return true;
}
function mugenFightExit(){
  mgFightCtrl.cleanup?.();
  mgFightCtrl.cleanup = null;
  mgFightCtrl.hudKey = "";
  mgb._twPanel?.unsub?.();
  mgb._twPanel = null;
  if(typeof twitchShow === "object" && twitchShow){
    twitchShow.detachGame("dayfight");
    if(typeof twitchShowTeardown === "function" && !twitchShow.isConsentPending?.()) twitchShowTeardown();
  }
  mugenBgmRestore();
  mugenClearAnnouncerOverlay();
  mgb.fightOn = false;
  mgb.fightMovesOpen = false;
  mgb.fightReelOpen = false;
  mgb.fightTwOpen = false;
  mgb.fightBracketOpen = false;
  mgb.fightVoiceOpen = false;
  mgb.fightChatLbOpen = false;
  mgb.fightModeOpen = false;
  mgb.fightMoreOpen = false;
  mgb.daybetBusy = false;
  mugenArcadeSelectClose();
  mgb.lib?.fightStop?.();
  if("_preFightMotif" in mgb){
    const prevMotif = mgb._preFightMotif;
    delete mgb._preFightMotif;
    if(prevMotif && prevMotif !== mgb.motifStyle){
      mgb.motifStyle = prevMotif;
      LS.set("ra_mgmotif", prevMotif);
      mgb.lib?.setMotifStyle?.(prevMotif);
    }
  }
  if(typeof document !== "undefined"){
    $("#mgf_hud")?.remove?.();
    document.body?.classList?.remove?.("mgfight");
  }
  if(typeof setWall === "function") setWall(!!mgb.fightPrevWall);
  if(mgb.on){ mgb.at = -1e9; if(typeof performance !== "undefined") mugenTick(performance.now()); }
  else if(typeof document !== "undefined"){ const c = $("#mgcv"); c?.getContext?.("2d")?.clearRect?.(0, 0, c.width, c.height); }
  mugenUi();
  mgb.studioRefresh?.();
  return true;
}
function mugenMenu(ev){ showMenu(ev, [{ hd:"BACKDROP" }, ...bgItems()]); }
function mugenTick(now){   /* 30 a second is the rate StepGen draws these at; 60 a second during DayFight! */
  const c = $("#mgcv");
  if(!c || !mgb.lib) return;
  const dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
  const wantW = Math.round(w * dpr), wantH = Math.round(h * dpr);
  const resized = c.width !== wantW || c.height !== wantH;
  const minStep = mgb.fightOn ? 14 : 33;
  if(!resized && now - mgb.at < minStep) return;
  mgb.at = now;
  if(resized){ c.width = wantW; c.height = wantH; }
  if(mgb.fightOn) mugenFightPollInputs();
  const audioCtx = { bass:typeof bass === "number" ? bass : 0, playing:!!S.playing, bpm:typeof lockedBpm === "number" ? lockedBpm : 0 };
  try{
    mgb.lib.paint(c.getContext("2d"), w, h, now, audioCtx);
    if(mgb.fightOn){
      const evs = mgb.lib.drainFightSounds?.() || [];
      for(const ev of evs){
        const playedAnn = !!(ev.announcer && mugenPlayMotifSfx(ev.announcer));
        if(ev.role || ev.actNo != null || ev.moveKind) mugenPlayCharSfx(ev.slot, ev.role || "", ev.actNo, ev.moveKind);
        if(ev.duckMs > 0) mugenBgmDuck(0.28, ev.duckMs);
        if(!playedAnn || ev.kind === "ko") mugenFightSynthSfx(ev.kind);
      }
      if(mgb.fightMode === "exhibition") mugenDayBetTick(now);
      mugenFightSyncHud();
    }
  }catch(e){
    console.warn(e);
    if(mgb.fightOn) mugenFightExit();
    mgb.on = false; document.body.classList.remove("mgbg", "mg-crt"); mugenClearSuperFlash(); flash("The stage stopped drawing. Back to MilkDrop"); mugenUi();
  }
}
addEventListener("keydown", e => { if(e.key === "Escape" && stage && !sp.play && sp.map < 0) setStage(false); });
let fsHudTimer = 0, fsHudHover = false, bgToastTimer = 0;
const BACKDROP_SWIPE_MIN_PX = 50, BACKDROP_SWIPE_MAX_MS = 900, BACKDROP_SWIPE_RATIO = 1.5;
const BACKDROP_SWIPE_IGNORE = "#fs_hud .fsh_top,#fs_hud .fsh_bot,#mgf_hud,#mgf_select_modal,#mgf_bet,#mgf_reel_pop,#mgf_tw_pop,#mgf_bracket_pop,#mgf_voice_pop,#mgf_chat_lb_pop,#ph_arr_bar,.ph_card.ph_draggable,.ph_note.ph_draggable,#sng_st_bar,#vp_stage_layer,#stpcv,#htphud,#htpchibi,#menu,#setup,#tvhud,#ride_hud,button,input,select,textarea,a";

function backdropActiveKind(source){
  const fsEl = typeof document !== "undefined" ? document.fullscreenElement : null;
  if(source !== "vizwindow"){
    const inFullStage = !!(wall || fill || stage || (fsEl && fsEl === $("#wall")) || (typeof idle === "boolean" && idle) || document.body.classList.contains("sngstage") || document.body.classList.contains("pgstage") || document.body.classList.contains("vpstage"));
    if(!inFullStage || (fsEl && fsEl === $("#vizhole"))) return "milk";
  }
  if(typeof cyber === "object" && cyber?.on) return "cyber";
  if(typeof mgb === "object" && mgb?.on) return "mugen";
  if(typeof ph === "object" && ph?.on) return "photo";
  return "milk";
}
function backdropMugenCatalog(){
  const demos = MUGEN_DEMO_STAGES.map(d => ({ key:"demo:" + d.id, demoId:d.id, name:d.name, demo:true }));
  const saved = (Array.isArray(mgb.list) ? mgb.list : []).filter(n => typeof n === "string" && n && !n.startsWith("demo:")).map(n => ({ key:n, demoId:"", name:n, demo:false }));
  return [...demos, ...saved];
}
function backdropInfo(source){
  const kind = backdropActiveKind(source);
  if(kind === "cyber"){
    return { kind:"cyber", title:"Gibson 3D Overdrive", shortTitle:"Gibson 3D", index:0, total:1, canStep:false, canFav:false, isFav:false, prevTitle:"Previous backdrop", nextTitle:"Next backdrop" };
  }
  if(kind === "mugen"){
    const cat = backdropMugenCatalog();
    const idx = cat.findIndex(item => mgb.demoId ? item.demoId === mgb.demoId : item.key === mgb.name);
    const cur = idx >= 0 ? cat[idx] : null;
    const label = cur ? cur.name : (mgb.name || "M.U.G.E.N. Stage");
    const posStr = idx >= 0 ? ` (${idx + 1}/${cat.length})` : "";
    return { kind:"mugen", title:"M.U.G.E.N.: " + label + posStr, shortTitle:label, index:idx, total:cat.length, canStep:cat.length > 0, canFav:false, isFav:false, prevTitle:"Previous M.U.G.E.N. stage", nextTitle:"Next M.U.G.E.N. stage" };
  }
  if(kind === "photo"){
    const total = ph.urls.length || ph.n || 0;
    const idx = total ? Math.max(0, ph.i) : -1;
    const laySpec = PHOTO_LAYOUTS[ph.layout] || PHOTO_LAYOUTS.single;
    const bookRow = ph.bookId !== PHOTO_DEFAULT_BOOK_ID ? (ph.books || []).find(b => b.id === ph.bookId) : null;
    const baseName = bookRow ? bookRow.name : "Photos";
    const posStr = total ? ` (${idx + 1}/${total})` : "";
    const layTag = ph.layout !== "single" ? ` - ${laySpec.short}` : "";
    const title = baseName + posStr + layTag;
    const shortTitle = bookRow ? (bookRow.name + layTag) : (total ? `${ph.layout !== "single" ? laySpec.short + " " : "Photos "}(${idx + 1}/${total})` : "Photos");
    return { kind:"photo", title, shortTitle, index:idx, total, canStep:total > 0, canFav:false, isFav:false, prevTitle:"Previous photo", nextTitle:"Next photo" };
  }
  const pName = viz2d && !viz ? "2D Reactive Mode" : (presetNames[pIdx] || "MilkDrop");
  const isFav = !!(presetNames[pIdx] && pfav.has(presetNames[pIdx]));
  const prefix = isFav ? "★ " : "";
  const countStr = presetNames.length && !(viz2d && !viz) ? `${pIdx + 1}/${presetNames.length} ` : "";
  return { kind:"milk", title:prefix + countStr + pName, shortTitle:pName, index:pIdx, total:presetNames.length, canStep:!!((viz || viz2d) && presetNames.length), canFav:!!viz, isFav, prevTitle:"Previous preset", nextTitle:"Next preset" };
}
function backdropPositionToast(el){
  if(typeof document === "undefined" || !el || !el.style) return 0;
  let topPx = 0;
  const hudTop = $("#fs_hud.on .fsh_top")?.getBoundingClientRect?.();
  if(hudTop && hudTop.height > 0) topPx = Math.max(68, Math.ceil(hudTop.bottom + 10));
  if(document.body?.classList?.contains?.("idle")){
    const tr = el.getBoundingClientRect?.();
    const toastH = Math.max(24, Math.ceil(tr?.height || 28));
    const vw = typeof innerWidth === "number" && innerWidth > 0 ? innerWidth : 1280;
    const vh = typeof innerHeight === "number" && innerHeight > 0 ? innerHeight : 800;
    const toastHalf = Math.min(220, Math.max(80, Math.ceil((tr?.width || 220) / 2)));
    const tLeft = vw / 2 - toastHalf, tRight = vw / 2 + toastHalf;
    const obsSels = ["#idclkwrap", "#idcard", "#idlyr", "#tvhud", "#tv_wand_pop", "#fs_hud.on .fsh_top", "#fs_hud.on .fsh_bot"];
    const rects = [];
    for(const sel of obsSels){
      const obs = $(sel);
      if(!obs || obs.hidden) continue;
      if(typeof getComputedStyle === "function"){
        try{
          const cs = getComputedStyle(obs);
          if(cs?.display === "none" || cs?.visibility === "hidden" || cs?.opacity === "0") continue;
        }catch{}
      }
      if(sel === "#tvhud" && !document.body.classList.contains("tv-hud-show")) continue;
      const r = obs.getBoundingClientRect?.();
      if(!r || !(r.height > 0) || !(r.bottom > r.top)) continue;
      const noHorizBox = (r.left || 0) === 0 && (r.right || 0) === 0 && !r.width;
      if(!noHorizBox && (r.right <= tLeft || r.left >= tRight)) continue;
      rects.push({ top:r.top, bottom:r.bottom, w:(sel === "#tvhud" || sel === "#tv_wand_pop") ? 4 : 1 });
    }
    const minTop = 12, maxTop = Math.max(minTop, vh - toastH - 10);
    const prefStart = Math.min(maxTop, Math.max(minTop, topPx || 68));
    const cands = [prefStart];
    for(const r of rects){
      if(r.bottom + 10 <= maxTop) cands.push(Math.ceil(r.bottom + 10));
      if(r.top - toastH - 10 >= minTop) cands.push(Math.floor(r.top - toastH - 10));
    }
    cands.push(minTop, maxTop);
    let bestTop = prefStart, bestPenalty = Infinity;
    for(const y of cands){
      const cy = Math.max(minTop, Math.min(maxTop, y));
      let pen = 0;
      for(const r of rects){
        const ov = Math.min(cy + toastH, r.bottom + 9) - Math.max(cy, r.top - 9);
        if(ov > 0) pen += ov * r.w;
      }
      if(pen < bestPenalty){
        bestPenalty = pen;
        bestTop = cy;
        if(pen === 0) break;
      }
    }
    topPx = bestTop;
  }
  el.style.top = topPx > 0 ? topPx + "px" : "";
  return topPx;
}
function backdropFeedback(text, kind){
  if(typeof document === "undefined" || !text) return null;
  let el = $("#bg_toast");
  const host = document.fullscreenElement || document.body;
  if(!el){
    el = document.createElement("div");
    el.id = "bg_toast";
    el.setAttribute?.("role", "status");
    el.setAttribute?.("aria-live", "polite");
  }
  if(host && el.parentElement !== host) host.append(el);
  if(el.dataset) el.dataset.kind = kind || "";
  el.textContent = String(text);
  const topPx = backdropPositionToast(el);
  if(el.style){
    el.style.top = topPx > 0 ? topPx + "px" : "";
  }
  el.classList.add("on");
  clearTimeout(bgToastTimer);
  bgToastTimer = setTimeout(() => { el.classList.remove("on"); }, 1600);
  return el;
}
async function stepBackdrop(dir, opts){
  if(typeof hasMod === "function" && !hasMod("milkdrop")) return { ok:false, kind:"disabled" };
  const d = dir < 0 ? -1 : 1;
  const kind = backdropActiveKind(opts?.source);
  const fsEl = typeof document !== "undefined" ? document.fullscreenElement : null;
  const fullSurface = !!(wall || fill || stage || (fsEl && (fsEl === $("#wall") || fsEl === $("#vizhole"))) || (typeof idle === "boolean" && idle) || document.body.classList.contains("sngstage") || document.body.classList.contains("pgstage") || document.body.classList.contains("vpstage"));
  const showToast = opts?.feedback !== false && fullSurface;
  if(kind === "cyber") return { ok:false, kind:"cyber" };
  if(kind === "mugen"){
    const cat = backdropMugenCatalog();
    if(!cat.length) return { ok:false, kind:"mugen", total:0 };
    if(mgb.busy){
      if(showToast) backdropFeedback("M.U.G.E.N.: loading...", "mugen");
      return { ok:false, kind:"mugen", busy:true };
    }
    const curIdx = cat.findIndex(item => mgb.demoId ? item.demoId === mgb.demoId : item.key === mgb.name);
    const nextIdx = curIdx < 0 ? (d < 0 ? cat.length - 1 : 0) : ((curIdx + d) % cat.length + cat.length) % cat.length;
    const target = cat[nextIdx];
    if(cat.length === 1){
      if(showToast) backdropFeedback("M.U.G.E.N.: " + target.name + " (1/1)", "mugen");
      return { ok:true, kind:"mugen", name:target.name, key:target.key, index:0, total:1 };
    }
    if(typeof idle === "boolean" && idle && typeof tvPickBackdrop === "function"){
      await tvPickBackdrop("mugen", target.key);
    } else if(typeof partyStageOn === "function" && partyStageOn() && typeof partyStagePickBackdrop === "function"){
      await partyStagePickBackdrop("mugen", target.key);
    } else {
      await bgUse("mugen", target.key);
    }
    const succeeded = !!(mgb.on && (target.demoId ? mgb.demoId === target.demoId : mgb.name === target.key));
    if(succeeded){
      fsHudSync();
      if(typeof vizSyncBar === "function") vizSyncBar();
      if(showToast) backdropFeedback("M.U.G.E.N.: " + target.name + " (" + (nextIdx + 1) + "/" + cat.length + ")", "mugen");
    }
    return { ok:succeeded, kind:"mugen", name:target.name, key:target.key, index:nextIdx, total:cat.length };
  }
  if(kind === "photo"){
    if(!ph.loaded) await photoLoad();
    if(!ph.urls.length) return { ok:false, kind:"photo", total:0 };
    photoShow(d);
    if(typeof vizSyncBar === "function") vizSyncBar();
    if(typeof tvSyncHud === "function") tvSyncHud();
    if(showToast){
      const laySpec = PHOTO_LAYOUTS[ph.layout] || PHOTO_LAYOUTS.single;
      const suffix = ph.layout !== "single" ? " - " + laySpec.short : "";
      backdropFeedback("Photo " + (ph.i + 1) + "/" + ph.urls.length + suffix, "photo");
    }
    return { ok:true, kind:"photo", index:ph.i, total:ph.urls.length, layout:ph.layout, bookId:ph.bookId };
  }
  if(!presetNames.length) return { ok:false, kind:"milk", total:0 };
  if(viz) stepPreset(d);
  else if(viz2d) setPreset(pIdx + d, 0);
  else return { ok:false, kind:"milk" };
  if(typeof idle === "boolean" && idle && typeof tvSyncHud === "function") tvSyncHud();
  const label = viz2d && !viz ? "2D Reactive Mode" : (presetNames[pIdx] || "Preset");
  const suffix = presetNames.length && !(viz2d && !viz) ? " (" + (pIdx + 1) + "/" + presetNames.length + ")" : "";
  if(showToast) backdropFeedback("MilkDrop: " + label + suffix, "milk");
  return { ok:true, kind:"milk", name:label, index:pIdx, total:presetNames.length };
}
function bindBackdropSwipe(el, source){
  if(!el || el._bgSwipeBound) return;
  el._bgSwipeBound = true;
  let sw = null;
  const finish = e => {
    const s0 = sw;
    if(!s0) return;
    if(e && e.pointerId != null && s0.id != null && e.pointerId !== s0.id) return;
    sw = null;
    if(typeof removeEventListener === "function"){
      removeEventListener("pointerup", onWinUp, true);
      removeEventListener("pointercancel", onWinCancel, true);
    }
    if(!e) return;
    const dx = e.clientX - s0.x, dy = e.clientY - s0.y, dt = performance.now() - s0.t;
    if(Math.abs(dx) >= BACKDROP_SWIPE_MIN_PX && Math.abs(dx) > BACKDROP_SWIPE_RATIO * Math.abs(dy) && dt < BACKDROP_SWIPE_MAX_MS){
      photoLastSwipeAt = performance.now();
      stepBackdrop(dx < 0 ? 1 : -1, { source }).catch(() => {});
    } else if(el === $("#wall") && Math.abs(dx) < 18 && Math.abs(dy) < 18 && fsHudActive() && !s0.target?.closest?.(BACKDROP_SWIPE_IGNORE) && !e.target?.closest?.(BACKDROP_SWIPE_IGNORE) && !(ph.on && photoStageContextOk() && s0.target?.closest?.(".ph_card,.ph_note"))){
      fsHudToggle();
    }
  };
  const cancel = e => {
    if(!sw) return;
    if(e && e.pointerId != null && sw.id != null && e.pointerId !== sw.id) return;
    sw = null;
    if(typeof removeEventListener === "function"){
      removeEventListener("pointerup", onWinUp, true);
      removeEventListener("pointercancel", onWinCancel, true);
    }
  };
  const onWinUp = e => finish(e);
  const onWinCancel = e => cancel(e);
  el.addEventListener("pointerdown", e => {
    if(mgb.fightOn) return;
    if(e.pointerType === "mouse" && e.button !== 0){ cancel(); return; }
    if(e.target?.closest?.(BACKDROP_SWIPE_IGNORE)){ cancel(); return; }
    if(sw){
      const concurrent = e.pointerId != null && sw.id != null && e.pointerId !== sw.id && (performance.now() - sw.t) < BACKDROP_SWIPE_MAX_MS;
      cancel();
      if(concurrent) return;
    }
    sw = { id:e.pointerId ?? null, x:e.clientX, y:e.clientY, t:performance.now(), target:e.target };
    if(typeof addEventListener === "function"){
      addEventListener("pointerup", onWinUp, true);
      addEventListener("pointercancel", onWinCancel, true);
    }
  });
  el.addEventListener("pointerup", finish);
  el.addEventListener("pointercancel", cancel);
}

function fsHudActive(){
  return !!(fill || document.fullscreenElement) && !stage && !document.body.classList.contains("idle") && !document.body.classList.contains("vpstage") && !document.body.classList.contains("sngstage") && !document.body.classList.contains("pgstage");
}
function ensureFsHud(){
  let el = $("#fs_hud");
  if(el) return el;
  const host = document.fullscreenElement || $("#wall") || document.body;
  el = document.createElement("div");
  el.id = "fs_hud";
  el.innerHTML = `<div class="fsh_top"><div class="fsh_meta"><b id="fs_name">MilkDrop</b><small id="fs_track">DayAmp</small></div><div class="fsh_top_acts"><button type="button" id="fs_like" class="fsh_like" aria-label="Save to Favorites" title="Save to Favorites (L)" hidden>♡</button>${typeof renderVolPillHtml === "function" ? renderVolPillHtml("fs_vol", { cls:"da_vol_compact", title:"Fullscreen volume", ariaLabel:"Fullscreen volume" }) : ""}<button type="button" id="fs_exit" class="fsh_exit" aria-label="Exit fullscreen" title="Exit fullscreen">✕</button></div></div><div class="fsh_bot"></div>`;
  const bot = el.querySelector(".fsh_bot");
  const btns = [
    ["fs_prev", "◂", "Previous preset", () => { stepBackdrop(-1).catch(() => {}); fsHudShow(); }],
    ["fs_play", "❚❚", "Play / Pause", () => { (S.playing ? ctl?.pause?.() : ctl?.play?.()); fsHudShow(); }],
    ["fs_next", "▸", "Next preset", () => { stepBackdrop(1).catch(() => {}); fsHudShow(); }],
    ["fs_fav", "★", "Favorite preset", () => { $("#v_fav")?.click(); fsHudSync(); fsHudShow(); }],
    ["fs_menu", "•••", "Visuals & controls", e => {
      fsHudShow(true);
      if(typeof showMenu !== "function") return;
      const info = backdropInfo("wall");
      const topAction = info.kind === "cyber"
        ? [{ label:"Exit Gibson 3D", fn:() => { if(typeof cyberOff === "function") cyberOff(); fsHudShow(); } }]
        : info.kind === "mugen"
          ? [{ label:"Next M.U.G.E.N. stage", fn:() => { stepBackdrop(1).catch(() => {}); fsHudShow(); } },
             { label:"M.U.G.E.N. Stage Studio...", fn:() => { fsHudHide(); mugenStudioOpen(); } }]
          : info.kind === "photo"
            ? [{ label:"Next photo", fn:() => { stepBackdrop(1).catch(() => {}); fsHudShow(); } },
               { label:() => ph.arrange ? "Done arranging photos" : "Arrange scrapbook photos...", fn:() => { fsHudHide(); photoArrangeSet(!ph.arrange); } },
               { label:"Photos & Scrapbook Studio...", fn:() => { fsHudHide(); photoStudioOpen(); } }]
            : [{ label:"Random preset", fn:() => { setPreset(rndPick()); fsHudShow(); } }];
      const fsFavLabel = () => {
        if(!S.track || isSpoilerMasked()) return "";
        const on = typeof isTrackFavorited === "function" ? isTrackFavorited(S.track) : false;
        return on ? "♥ Remove from Favorites (L)" : "♡ Save to Favorites (L)";
      };
      showMenu(e, [
        { hd:"FULLSCREEN CONTROLS" },
        ...topAction,
        ...(S.track && !isSpoilerMasked() ? [{ label:fsFavLabel, on:() => (typeof isTrackFavorited === "function" && isTrackFavorited(S.track)), stay:true, fn:() => { if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(S.track); else if(typeof toggleLike === "function") toggleLike(); fsHudSync(); } }] : []),
        { label:"Next track", fn:() => { ctl?.next?.(); fsHudShow(); } },
        ...(typeof tapBeatSync === "function" ? [{ label:"Tap Beat (Lock BPM)", stay:true, fn:() => { tapBeatSync(); fsHudSync(); } }] : []),
        ...(typeof setSource === "function" ? [{ label:srcMode === "mic" ? "Stop Room Mic" : "Room Mic (Follow room)", stay:true, fn:() => { setSource(srcMode === "mic" ? "synth" : "mic"); fsHudSync(); } }] : []),
        { sub:"Backdrop", items:bgItems },
        ...(typeof vizSurf === "object" && typeof vizSurfSet === "function" ? [{ label:() => "Channel Surf: " + (vizSurf.on ? "ON (" + (typeof vizSurfEveryLabel === "function" ? vizSurfEveryLabel() : vizSurf.every) + ")" : "OFF"), on:() => !!vizSurf.on, stay:true, fn:() => { vizSurfSet(!vizSurf.on, { immediate: !vizSurf.on }); fsHudSync(); fsHudShow(); } }] : []),
        ...(typeof discordVoiceSetOpen === "function" ? [{ label:() => (typeof discordVoice === "object" && discordVoice.on) ? "Discord Listening Overlay: ON" : "Discord Listening Overlay", on:() => typeof discordVoice === "object" && !!discordVoice.on, stay:true, fn:() => {
          const nextOn = !(typeof discordVoice === "object" && discordVoice.on);
          if(nextOn && typeof discordVoiceUpdate === "function"){
            const curInfo = backdropInfo("wall");
            const trTxt = (S.track && !isSpoilerMasked()) ? (S.track.name + (S.track.artists ? " - " + S.track.artists : "")) : "";
            const topicTxt = [trTxt, curInfo?.title].filter(Boolean).join(" · ") || "MilkDrop Listening Party";
            discordVoiceUpdate({ game:"visuals", gameTitle:"Listening Party", topic:topicTxt, cast:[], spotlight:{ up:"Host", role:"ON AUX" } });
          }
          discordVoiceSetOpen(nextOn);
          if(typeof flash === "function") flash(nextOn ? "Discord Listening Overlay active" : "Discord Listening Overlay hidden");
          fsHudShow();
        } }] : []),
        ...((typeof enterTV === "function" || typeof setTv === "function") ? [{ label:"Enter TV Mode", fn:() => { fsHudHide(); if(typeof enterTV === "function") enterTV(); else setTv(true); } }] : []),
        ...(typeof setSingStage === "function" ? [{ label:"Sing Stage", fn:() => { fsHudHide(); setSingStage(true); } }] : []),
        { hr:1 },
        ...(typeof openMenu === "function" ? [{ label:"Main Menu…", fn:() => openMenu(e) }] : [])
      ]);
    }]
  ];
  for(const [id, lbl, ttl, fn] of btns){
    const b = document.createElement("button");
    b.type = "button"; b.id = id; b.textContent = lbl; b.title = ttl; b.setAttribute("aria-label", ttl);
    b.onclick = ev => { ev.stopPropagation(); fn(ev); };
    bot.append(b);
  }
  const onFsEnter = () => { fsHudHover = true; clearTimeout(fsHudTimer); };
  const onFsLeave = () => { fsHudHover = false; if(fsHudActive() && !el.classList.contains("dim")) fsHudShow(); };
  el.querySelector(".fsh_top")?.addEventListener?.("pointerenter", onFsEnter);
  el.querySelector(".fsh_top")?.addEventListener?.("pointerleave", onFsLeave);
  bot?.addEventListener?.("pointerenter", onFsEnter);
  bot?.addEventListener?.("pointerleave", onFsLeave);
  el.querySelector("#fs_like")?.addEventListener?.("click", ev => {
    ev.stopPropagation();
    if(typeof toggleTrackFavorite === "function") toggleTrackFavorite(S.track);
    else if(typeof toggleLike === "function") toggleLike();
    fsHudShow();
  });
  el.querySelector("#fs_exit").onclick = ev => { ev.stopPropagation(); goFull(); };
  if(typeof wireVolPill === "function") wireVolPill(el, "fs_vol", { onChange: () => fsHudShow() });
  host.append(el);
  return el;
}
function fsHudSync(){
  const el = $("#fs_hud");
  if(!el) return;
  const on = fsHudActive();
  el.classList.toggle("on", on);
  if(!on) return;
  const info = backdropInfo("wall");
  const nm = $("#fs_name"), tr = $("#fs_track"), likeB = $("#fs_like");
  const masked = isSpoilerMasked();
  if(nm) nm.textContent = info.title;
  if(tr){
    if(masked){
      tr.textContent = "Dayless Mystery Round - Spoiler Shield";
    }else{
      const bpmVal = typeof lockedBpm === "number" ? lockedBpm : 0;
      const srcLbl = loc?.on ? "Local File" : srcMode === "mic" ? "Room Mic" : srcMode === "tab" ? "Tab Audio" : (bpmVal ? bpmVal + " BPM" : "Synth Beat");
      tr.textContent = (S.track ? (S.playing ? "▶ " : "❚❚ ") + S.track.name + " - " + S.track.artists : "No track") + " · " + srcLbl;
    }
  }
  if(typeof discordVoice === "object" && discordVoice.on && discordVoice.game === "visuals" && typeof discordVoiceUpdate === "function"){
    const trTxt = (!masked && S.track) ? (S.track.name + (S.track.artists ? " - " + S.track.artists : "")) : "";
    const topicTxt = [trTxt, info.title].filter(Boolean).join(" · ") || "MilkDrop Listening Party";
    if(discordVoice.topic !== topicTxt) discordVoiceUpdate({ topic:topicTxt });
  }
  if(likeB){
    const showLike = !masked && !!S.track;
    const likedNow = showLike && (typeof isTrackFavorited === "function" ? isTrackFavorited(S.track) : false);
    likeB.hidden = !showLike;
    likeB.classList.toggle("on", likedNow);
    likeB.textContent = likedNow ? "♥" : "♡";
    likeB.title = likedNow ? "Remove from Favorites (L)" : "Save to Favorites (L)";
    likeB.setAttribute("aria-label", likeB.title);
    likeB.setAttribute("aria-pressed", likedNow ? "true" : "false");
  }
  const prevB = $("#fs_prev"), nextB = $("#fs_next"), favB = $("#fs_fav"), playB = $("#fs_play");
  if(prevB){ prevB.title = info.prevTitle; prevB.setAttribute?.("aria-label", info.prevTitle); prevB.disabled = info.kind === "cyber"; }
  if(nextB){ nextB.title = info.nextTitle; nextB.setAttribute?.("aria-label", info.nextTitle); nextB.disabled = info.kind === "cyber"; }
  if(favB){
    favB.hidden = info.kind !== "milk";
    favB.disabled = info.kind !== "milk";
    favB.classList.toggle("on", info.kind === "milk" && info.isFav);
  }
  if(playB) playB.textContent = S.playing ? "❚❚" : "▶";
}
function fsHudShow(persist){
  if(!fsHudActive()){ fsHudHide(); return; }
  const el = ensureFsHud();
  el.inert = false;
  el.classList.add("on");
  el.classList.remove("dim");
  fsHudSync();
  clearTimeout(fsHudTimer);
  if(!persist && !fsHudHover){
    fsHudTimer = setTimeout(() => {
      if(fsHudHover || $("#menu")?.style.display === "block" || $("#setup")?.classList.contains("show")) return fsHudShow();
      el.classList.add("dim");
      el.inert = true;
    }, 2200);
  }
}
function fsHudHide(){
  clearTimeout(fsHudTimer);
  fsHudHover = false;
  const el = $("#fs_hud");
  if(el){ el.classList.remove("on"); el.classList.remove("dim"); el.inert = true; }
}
function fsHudToggle(){
  const el = $("#fs_hud");
  if(!el || !el.classList.contains("on") || el.classList.contains("dim")) fsHudShow();
  else { clearTimeout(fsHudTimer); fsHudHover = false; el.classList.add("dim"); el.inert = true; }
}
function setFill(v){
  if(v && typeof idle === "boolean" && idle && typeof idleSet === "function") idleSet(false);
  if(v && typeof partyStageOn === "function" && partyStageOn() && typeof partyStageSet === "function") partyStageSet(false);
  if(v && typeof sngStageOn === "function" && sngStageOn() && typeof setSingStage === "function") setSingStage(false);
  fill = v; document.body.classList.toggle("fill", v);
  if(!wall && $("#mdc") && $("#mdo")){ const tgt = v ? $("#wall") : $("#vizhole"); if(tgt) tgt.prepend($("#mdc"), $("#mdo")); }
  sizeViz();
  if(v){ if(!viz && !viz2d && !mgb.on && (!ph.on || (typeof photoMilkActive === "function" && photoMilkActive())) && !cyber.on) initViz(); fsHudShow(); flash("Filling the window. Tap screen for menu, Esc to leave"); }
  else fsHudHide();
}
addEventListener("keydown", e => { if(e.key === "Escape" && fill) setFill(false); });
const goFull = () => { if(typeof idle === "boolean" && idle && typeof tvToggleFs === "function") return tvToggleFs(); if(typeof partyStageOn === "function" && partyStageOn() && typeof partyStageSet === "function") return partyStageSet(false); if(typeof vpSt === "object" && vpSt.stage) return vpSetStage(false); if(typeof sngStageOn === "function" && sngStageOn()) return setSingStage(false); if(stage) return setStage(false); if(streamer || fill || (typeof phone !== "undefined" && phone)) return setFill(!fill); const h = (mgb.on || ph.on || cyber.on || wall) ? ($("#wall") || $("#mdc")?.parentElement) : $("#mdc")?.parentElement; if(!h) return; (document.fullscreenElement ? document.exitFullscreen() : h.requestFullscreen())?.catch?.(() => setFill(!fill)); };
let vizholeLastOpen = 0;
const VIZ_SURF_SOURCES = [
  ["milk", "MilkDrop"],
  ["mugen", "M.U.G.E.N."],
  ["photo", "Photos"],
  ["cyber", "3D Gibson"]
];
const VIZ_SURF_INTERVALS = [
  ["30s", "30s", 30000],
  ["60s", "60s", 60000],
  ["2m", "2m", 120000],
  ["5m", "5m", 300000],
  ["song", "Per Song", 0]
];
function vizSurfNormalizeEvery(val){
  if(val === 0 || val === "song" || val === "per-song") return "song";
  if(val === 30 || val === "30s" || val === 30000) return "30s";
  if(val === 120 || val === "2m" || val === 120000) return "2m";
  if(val === 300 || val === "5m" || val === 300000) return "5m";
  return "60s";
}
function vizSurfSanitize(raw){
  const validIds = new Set(VIZ_SURF_SOURCES.map(s => s[0]));
  const srcList = [];
  if(Array.isArray(raw?.sources)){
    for(const id of raw.sources){
      if(validIds.has(id) && !srcList.includes(id)) srcList.push(id);
    }
  }
  return {
    on: !!raw?.on,
    every: vizSurfNormalizeEvery(raw?.every),
    sources: srcList.length ? srcList : ["milk", "mugen", "photo"]
  };
}
const vizSurf = (() => {
  let saved = null;
  try{
    const raw = LS.get("ra_vsurf");
    if(raw) saved = JSON.parse(raw);
  }catch{}
  const base = vizSurfSanitize(saved);
  return {
    ...base,
    lastSwapAt: 0,
    lastSongKey: "",
    busy: false
  };
})();
function vizSurfSave(){
  try{
    LS.set("ra_vsurf", JSON.stringify({
      on: !!vizSurf.on,
      every: vizSurfNormalizeEvery(vizSurf.every),
      sources: [...vizSurf.sources]
    }));
  }catch{}
}
function vizSurfEligibleSources(){
  const enabled = new Set(vizSurf.sources);
  const out = [];
  for(const [id] of VIZ_SURF_SOURCES){
    if(!enabled.has(id)) continue;
    if(id === "photo" && !(typeof ph === "object" && Array.isArray(ph.urls) && ph.urls.length > 0)) continue;
    if(id === "cyber" && typeof cyberOn !== "function") continue;
    out.push(id);
  }
  return out;
}
function vizSurfEveryLabel(every = vizSurf.every){
  const norm = vizSurfNormalizeEvery(every);
  const hit = VIZ_SURF_INTERVALS.find(x => x[0] === norm);
  return hit ? hit[1] : "60s";
}
function vizSurfIsPaused(){
  if(typeof ph === "object" && ph?.arrange) return true;
  if(typeof mgb === "object" && mgb?.fightOn) return true;
  if(typeof stage === "boolean" && stage) return true;
  if(typeof partyStageOn === "function" && partyStageOn()) return true;
  if(typeof sngStageOn === "function" && sngStageOn()) return true;
  if(typeof vpSt === "object" && vpSt?.stage) return true;
  if(typeof DEMO_RIDE_STATE === "object" && DEMO_RIDE_STATE?.active) return true;
  if(["#setup", "#mgf_select_modal", "#snghelp"].some(id => $(id)?.classList?.contains?.("show"))) return true;
  return false;
}
function vizSurfSet(on, opts = {}){
  if(typeof hasMod === "function" && !hasMod("milkdrop")) return false;
  vizSurf.on = !!on;
  if(opts.every !== undefined) vizSurf.every = vizSurfNormalizeEvery(opts.every);
  if(Array.isArray(opts.sources)) vizSurf.sources = vizSurfSanitize({ sources: opts.sources }).sources;
  vizSurf.lastSwapAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  vizSurf.lastSongKey = typeof S === "object" && S?.track ? (S.track.uri || S.track.name || "") : "";
  vizSurfSave();
  vizSyncBar();
  if(typeof idle === "boolean" && idle && typeof tvSyncHud === "function") tvSyncHud();
  if(!opts.quiet && typeof flash === "function") flash("Channel Surf: " + (vizSurf.on ? "ON (" + vizSurfEveryLabel() + ")" : "OFF"));
  if(vizSurf.on && opts.immediate) vizSurfStep(1, { quiet: true });
  return vizSurf.on;
}
function vizSurfToggleSource(id){
  if(!VIZ_SURF_SOURCES.some(s => s[0] === id)) return false;
  const has = vizSurf.sources.includes(id);
  if(has && vizSurf.sources.length <= 1){
    if(typeof flash === "function") flash("Keep at least 1 Channel Surf source");
    return false;
  }
  const nextSet = new Set(has ? vizSurf.sources.filter(x => x !== id) : [...vizSurf.sources, id]);
  vizSurf.sources = VIZ_SURF_SOURCES.map(s => s[0]).filter(x => nextSet.has(x));
  vizSurfSave();
  vizSyncBar();
  if(typeof idle === "boolean" && idle && typeof tvSyncHud === "function") tvSyncHud();
  return true;
}
function vizSurfCycleEvery(){
  const cur = vizSurfNormalizeEvery(vizSurf.every);
  const idx = VIZ_SURF_INTERVALS.findIndex(x => x[0] === cur);
  const nxt = VIZ_SURF_INTERVALS[(idx + 1) % VIZ_SURF_INTERVALS.length][0];
  vizSurf.every = nxt;
  vizSurf.lastSwapAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  vizSurfSave();
  vizSyncBar();
  if(typeof idle === "boolean" && idle && typeof tvSyncHud === "function") tvSyncHud();
  if(typeof flash === "function") flash("Channel Surf interval: " + vizSurfEveryLabel());
  return vizSurf.every;
}
async function vizSurfStep(dir = 1, opts = {}){
  if(vizSurf.busy || (typeof hasMod === "function" && !hasMod("milkdrop"))) return false;
  const pool = vizSurfEligibleSources();
  if(!pool.length) return false;
  const cur = vizWindowKind();
  const step = dir < 0 ? -1 : 1;
  let target = cur;
  vizSurf.busy = true;
  try{
    if(pool.length === 1){
      target = pool[0];
      if(target !== cur) await vizSelectSource(target);
      else if(cur === "milk" && typeof stepPreset === "function") stepPreset(step);
      else if((cur === "mugen" || cur === "photo") && typeof stepBackdrop === "function") await stepBackdrop(step, { source: cur, feedback: false });
    } else {
      const idx = pool.indexOf(cur);
      target = idx < 0 ? pool[0] : pool[(idx + step + pool.length) % pool.length];
      await vizSelectSource(target);
    }
  }finally{
    vizSurf.busy = false;
  }
  vizSurf.lastSwapAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  vizSurf.lastSongKey = typeof S === "object" && S?.track ? (S.track.uri || S.track.name || "") : "";
  if(!opts.quiet){
    const lbl = VIZ_SURF_SOURCES.find(s => s[0] === target)?.[1] || target;
    if(typeof flash === "function") flash("Channel Surf -> " + lbl);
    if(typeof backdropFeedback === "function" && (wall || fill || (typeof idle === "boolean" && idle))){
      backdropFeedback("Channel Surf · " + lbl, "surf");
    }
  }
  if(typeof idle === "boolean" && idle && typeof tvSyncHud === "function") tvSyncHud();
  return true;
}
function vizSurfTick(now = (typeof performance !== "undefined" ? performance.now() : Date.now())){
  if(!vizSurf.on || vizSurf.busy || (typeof hasMod === "function" && !hasMod("milkdrop")) || vizSurfIsPaused()) return false;
  const every = vizSurfNormalizeEvery(vizSurf.every);
  if(every === "song"){
    const key = typeof S === "object" && S?.track ? (S.track.uri || S.track.name || "") : "";
    if(!key) return false;
    if(!vizSurf.lastSongKey){
      vizSurf.lastSongKey = key;
      return false;
    }
    if(key !== vizSurf.lastSongKey){
      vizSurf.lastSongKey = key;
      vizSurf.lastSwapAt = now;
      vizSurfStep(1);
      return true;
    }
    return false;
  }
  const ms = (VIZ_SURF_INTERVALS.find(x => x[0] === every) || VIZ_SURF_INTERVALS[1])[2];
  if(!vizSurf.lastSwapAt){
    vizSurf.lastSwapAt = now;
    return false;
  }
  if(now - vizSurf.lastSwapAt >= ms){
    vizSurf.lastSwapAt = now;
    vizSurfStep(1);
    return true;
  }
  return false;
}
function vizWindowKind(){
  if(typeof cyber === "object" && cyber?.on) return "cyber";
  if(typeof mgb === "object" && mgb?.on) return "mugen";
  if(typeof ph === "object" && ph?.on) return "photo";
  return "milk";
}
function vizDefaultMsg(){
  const k = vizWindowKind();
  const isPhone = typeof document !== "undefined" && !!document.body?.classList?.contains?.("phone");
  const fsTip = isPhone ? "TAP VIEWPORT FOR FULLSCREEN" : "DOUBLE-CLICK FOR FULLSCREEN";
  if(k === "photo") return (typeof ph === "object" && ph?.urls?.length) ? "SCRAPBOOK STAGE ACTIVE<br>" + fsTip : "PHOTO SCRAPBOOK<br>TAP STUDIO FOR PHOTOS OR DEMO";
  if(k === "mugen") return (typeof mgb === "object" && mgb?.on) ? "M.U.G.E.N. STAGE ACTIVE<br>" + fsTip : "M.U.G.E.N. STAGES<br>TAP STUDIO TO PICK STAGE";
  if(k === "cyber") return "3D GIBSON STAGE<br>" + fsTip;
  if(typeof wall === "boolean" && wall) return "WALLPAPER ACTIVE<br>" + fsTip;
  return isPhone ? "TAP ANYWHERE<br>TO IGNITE MILKDROP" : "CLICK ANYWHERE<br>TO IGNITE MILKDROP";
}
async function vizSelectSource(kind){
  if(kind === "cyber"){
    if(typeof mgb === "object" && mgb?.fightOn && typeof mugenFightExit === "function") mugenFightExit();
    if(typeof ph === "object" && ph?.arrange) photoArrangeSet(false);
    if(typeof cyberOn === "function") cyberOn();
    vizSyncBar();
    return true;
  }
  if(typeof cyber === "object" && cyber?.on && typeof cyberOff === "function") cyberOff();
  if(kind === "mugen"){
    const fallbackDemo = "demo:" + MUGEN_DEMO_STAGES[0].id;
    const pick = (typeof mgb === "object" && (mgb.name || (Array.isArray(mgb.list) && mgb.list[0]))) || fallbackDemo;
    await bgUse("mugen", pick);
    if(!mgb.on && pick !== fallbackDemo) await bgUse("mugen", fallbackDemo);
    vizSyncBar();
    return true;
  }
  if(kind === "photo"){
    if(!ph.loaded) await photoLoad();
    if(!ph.urls.length){
      photoStudioOpen();
      vizSyncBar();
      return false;
    }
    await bgUse("photo");
    vizSyncBar();
    return true;
  }
  await bgUse("milk");
  if(!viz && !viz2d && typeof initViz === "function") await initViz(true);
  vizSyncBar();
  return true;
}
function vizMenuItems(){
  const curKind = vizWindowKind();
  const isPhone = typeof document !== "undefined" && !!document.body?.classList?.contains?.("phone");
  const ev = PH_EVERY.find(e => e[0] === ph.every) || PH_EVERY[4];
  return [
    { hd:"VISUALS SOURCE" },
    { label:"MilkDrop Visualizer", on:() => vizWindowKind() === "milk", fn:() => vizSelectSource("milk") },
    { label:"M.U.G.E.N. Animated Stages", on:() => vizWindowKind() === "mugen", fn:() => vizSelectSource("mugen") },
    { label:"Photos & Scrapbook", on:() => vizWindowKind() === "photo", fn:() => vizSelectSource("photo") },
    { label:"3D Gibson Stage", on:() => vizWindowKind() === "cyber", fn:() => vizSelectSource("cyber") },
    { label:"Show behind windows (Wallpaper)", on:() => wall, fn:() => $("#v_wall")?.click() },
    { hr:1 },
    ...(curKind === "photo" ? [
      { hd:"SCRAPBOOK ACTIONS" },
      { label:"Photos & Scrapbook Studio...", fn:photoStudioOpen },
      ...(ph.urls.length ? [
        { label:() => ph.arrange ? "Done arranging photos" : "Arrange scrapbook on screen...", fn:() => photoArrangeSet(!ph.arrange) },
        { label:"Add photos...", fn:() => photoPick() },
        { label:() => { const cur = PH_EVERY.find(e => e[0] === ph.every) || PH_EVERY[4]; return "Auto-advance: " + cur[1] + " (tap to cycle)"; }, stay:true, fn:() => { const i = PH_EVERY.findIndex(e => e[0] === ph.every); photoSetEvery(PH_EVERY[((i < 0 ? 4 : i) + 1) % PH_EVERY.length][0], true); vizSyncBar(); } }
      ] : [{ label:"Load Demo Scrapbook", fn:() => photoLoadDemoScrapbook() }])
    ] : curKind === "mugen" ? [
      { hd:"M.U.G.E.N. ACTIONS" },
      { label:"M.U.G.E.N. Stage Studio...", fn:mugenStudioOpen },
      ...MUGEN_DEMO_STAGES.map(d => ({ label:"Demo: " + d.name, on:() => mgb.on && mgb.demoId === d.id, fn:() => mugenUseDemo(d.id) })),
      { label:"Play DayFight! Rhythm-Fighter...", fn:() => mugenFightEnter({ vs:!!mgb.vsIntro }) }
    ] : curKind === "cyber" ? [
      { hd:"3D GIBSON STAGE" },
      { label:"Turn off 3D Gibson Stage", fn:() => { cyberOff(); vizSyncBar(); } }
    ] : [
      { hd:"MILKDROP OPTIONS" },
      ...((viz2d || !viz) ? [{ label:"Retry MilkDrop WebGL2", fn:() => initViz(true) }] : []),
      { label:() => "Brightness: " + Math.round(vizDim*100) + "% (tap to step)", stay:true, fn:() => { const steps = [1, .8, .6, .45, .3], i = steps.findIndex(s => s < vizDim - .001); setVizDim(i < 0 ? 1 : steps[i]); } },
      { label:"Reduce flashing (calm)", on:() => calm, stay:true, fn:() => setCalm(!calm) },
      { label:"Ban current preset", fn:banPreset }
    ]),
    { hr:1 }, { hd:"CHANNEL SURF (AUTO-MIX)" },
    { label:() => "Channel Surf: " + (vizSurf.on ? "ON (" + vizSurfEveryLabel() + ")" : "OFF"), on:() => vizSurf.on, stay:true, fn:() => vizSurfSet(!vizSurf.on, { immediate: !vizSurf.on }) },
    { label:() => "Interval: " + vizSurfEveryLabel() + " (tap to cycle)", stay:true, fn:() => vizSurfCycleEvery() },
    { label:"Step to next source now", fn:() => vizSurfStep(1) },
    ...VIZ_SURF_SOURCES.map(([id, lbl]) => ({ label:() => "Include: " + lbl + (id === "photo" && !ph.urls.length ? " (needs photos)" : ""), on:() => vizSurf.sources.includes(id), stay:true, fn:() => vizSurfToggleSource(id) })),
    { hr:1 }, { hd:"STUDIOS & MODES" },
    { label:"Photos & Scrapbook Studio...", fn:photoStudioOpen },
    { label:"M.U.G.E.N. Stage Studio...", fn:mugenStudioOpen },
    { label:"Enter TV Mode now", note:isPhone ? "" : "Shift+T", fn:enterTV },
    { hr:1 }, { hd:"AUDIO SOURCE" },
    { label:"Stand-in beat (synthetic)", on:() => srcMode === "synth" && !loc.on, fn:() => setSource("synth") },
    { label:"Follow tab audio (real sound)...", on:() => srcMode === "tab", fn:() => setSource(srcMode === "tab" ? "synth" : "tab") },
    { label:"Follow room microphone...", on:() => srcMode === "mic", fn:() => setSource(srcMode === "mic" ? "synth" : "mic") },
    ...(typeof tapBeatSync === "function" ? [{ label:"Tap Beat to lock BPM (headphones workaround)", note:() => typeof lockedBpm === "number" && lockedBpm ? lockedBpm + " BPM" : "", stay:true, fn:tapBeatSync }] : []),
    { hr:1 },
    { label:"Visuals & Backdrop Settings...", note:isPhone ? "" : ",", fn:() => openSettings("vis") }
  ];
}
function vizSyncBar(wait){
  if(typeof document === "undefined") return;
  const k = vizWindowKind();
  const isPhone = !!document.body?.classList?.contains?.("phone");
  $("#viz")?.classList?.toggle?.("surf-on", !!vizSurf.on);
  $("#vs_milk")?.classList?.toggle?.("on", k === "milk");
  $("#vs_mugen")?.classList?.toggle?.("on", k === "mugen");
  $("#vs_photo")?.classList?.toggle?.("on", k === "photo");
  $("#vs_cyber")?.classList?.toggle?.("on", k === "cyber");
  const stBtn = $("#vs_studio");
  if(stBtn){
    stBtn.textContent = k === "cyber" ? "TV" : "STUDIO";
    stBtn.title = k === "photo" ? "Open Photos & Scrapbook Studio"
      : k === "mugen" ? "Open M.U.G.E.N. Stage Studio"
      : k === "cyber" ? "Enter TV Mode"
      : "Open Visuals Studios & TV Mode";
  }
  const pn = $("#pname");
  if(pn){
    const surfPre = vizSurf.on ? "⟳ " : "";
    const surfTip = vizSurf.on ? (" · Channel Surf (" + vizSurfEveryLabel() + ")") : "";
    if(k === "milk"){
      const name = presetNames[pIdx] || "MilkDrop";
      if(viz && presetNames.length){
        pn.textContent = surfPre + (wait ? "… " : pfav.has(name) ? "★ " : "") + (pIdx + 1) + "/" + presetNames.length + "  " + name;
        pn.title = name + surfTip;
      } else if(viz2d){
        pn.textContent = surfPre + "2D Reactive Mode";
        pn.title = "Tap ≡ -> Retry MilkDrop WebGL2" + surfTip;
      } else if(surfPre){
        pn.textContent = surfPre + "MilkDrop";
        pn.title = "MilkDrop" + surfTip;
      }
    } else {
      const info = backdropInfo("vizwindow");
      pn.textContent = surfPre + info.title;
      pn.title = info.title + surfTip;
    }
  }
  const vp = $("#v_prev"), vn = $("#v_next"), vf = $("#v_fav"), vr = $("#v_rnd"), vm = $("#v_mode"), vw = $("#v_wall"), vh = $("#vizhole");
  if(vp) vp.title = k === "photo" ? "Previous photo ([)" : k === "mugen" ? "Previous M.U.G.E.N. stage ([)" : k === "cyber" ? "3D Gibson Stage" : "Previous preset ([)";
  if(vn) vn.title = k === "photo" ? "Next photo (])" : k === "mugen" ? "Next M.U.G.E.N. stage (])" : k === "cyber" ? "3D Gibson Stage" : "Next preset (])";
  if(vf){
    if(k === "milk"){
      vf.classList?.add?.("sm");
      vf.classList?.remove?.("gone");
      vf.textContent = "★";
      vf.classList?.toggle?.("on", !!(presetNames[pIdx] && pfav.has(presetNames[pIdx])));
      vf.title = "Favourite this preset";
    } else if(k === "photo"){
      vf.classList?.remove?.("sm", "gone");
      vf.textContent = "EDIT";
      vf.classList?.toggle?.("on", !!(typeof ph === "object" && ph?.arrange));
      vf.title = "Arrange scrapbook photos on screen";
    } else {
      vf.classList?.add?.("gone");
      vf.classList?.remove?.("on");
    }
  }
  if(vr){
    if(k === "photo"){ vr.textContent = "SHUF"; vr.classList?.toggle?.("on", !!ph.shuffle); vr.title = "Toggle photo shuffle"; }
    else if(k === "mugen"){ vr.textContent = "RND"; vr.classList?.remove?.("on"); vr.title = "Random M.U.G.E.N. stage"; }
    else if(k === "cyber"){ vr.textContent = "FX"; vr.classList?.remove?.("on"); vr.title = "Pulse 3D Gibson stage"; }
    else { vr.textContent = "RND"; vr.classList?.remove?.("on"); vr.title = "Random preset"; }
  }
  if(vm){
    if(k === "photo"){ vm.textContent = "VIBE"; vm.classList?.remove?.("on"); vm.title = "Quick Vibes (Family Living Room, Kitchen Corkboard, Living Room TV, Cozy Morning, Retro '97 Tape)"; }
    else if(k === "mugen"){ vm.textContent = "FIGHT"; vm.classList?.toggle?.("on", !!mgb.fightOn); vm.title = "Play DayFight! Rhythm-Fighter"; }
    else if(k === "cyber"){ vm.textContent = "TV"; vm.classList?.toggle?.("on", typeof idle === "boolean" && idle); vm.title = "Launch TV Mode"; }
    else { vm.textContent = vizMode.toUpperCase(); vm.classList?.toggle?.("on", vizMode !== "hold"); vm.title = "DNA: every song gets its own preset · AUTO: change every 25s · FAVS: starred only · HOLD: stay put"; }
  }
  if(vw) vw.classList?.toggle?.("on", !!wall);
  if(vh) vh.title = isPhone ? "Tap for fullscreen" : "Double-click: fullscreen";
  if(!initViz.busy){
    if(k !== "milk") vizMsg(vizDefaultMsg());
    else vizMsg(wall || !(viz || viz2d) ? vizDefaultMsg() : "");
  }
}
if($("#vs_milk")) $("#vs_milk").onclick = () => vizSelectSource("milk");
if($("#vs_mugen")) $("#vs_mugen").onclick = () => vizSelectSource("mugen");
if($("#vs_photo")) $("#vs_photo").onclick = () => vizSelectSource("photo");
if($("#vs_cyber")) $("#vs_cyber").onclick = () => vizSelectSource("cyber");
if($("#vs_studio")) $("#vs_studio").onclick = ev => {
  const k = vizWindowKind();
  if(k === "photo") return photoStudioOpen();
  if(k === "mugen") return mugenStudioOpen();
  if(k === "cyber") return typeof enterTV === "function" && enterTV();
  if(typeof showMenu === "function") showMenu(ev, [
    { hd:"VISUALS STUDIOS" },
    { label:"Photos & Scrapbook Studio...", fn:photoStudioOpen },
    { label:"M.U.G.E.N. Stage Studio...", fn:mugenStudioOpen },
    { label:"3D Gibson Stage", fn:() => vizSelectSource("cyber") },
    { hr:1 },
    { label:"Enter TV Mode now", fn:enterTV }
  ]);
};
const onBackdropDblClick = e => {
  if(e?.target?.closest?.(BACKDROP_SWIPE_IGNORE)) return;
  if(performance.now() - vizholeLastOpen < 480) return;
  goFull();
};
if($("#v_full")) $("#v_full").onclick = goFull; if($("#vizhole")) $("#vizhole").ondblclick = onBackdropDblClick; if($("#wall")) $("#wall").ondblclick = onBackdropDblClick;
if($("#vizhole")) $("#vizhole").addEventListener("click", e => {
  if(e?.target?.closest?.(BACKDROP_SWIPE_IGNORE)) return;
  const k = vizWindowKind();
  if(k !== "milk"){
    if(!fill && !(typeof document !== "undefined" && document.fullscreenElement)){
      vizholeLastOpen = performance.now();
      goFull();
    }
    return;
  }
  if(!viz){ if(typeof initAudio === "function") initAudio(); initViz(true); }
});
if($("#phbg")) $("#phbg").addEventListener("dragstart", e => e.preventDefault());
bindBackdropSwipe($("#vizhole"), "vizhole");
bindBackdropSwipe($("#wall"), "wall");
document.addEventListener("fullscreenchange", sizeViz);
/* Full screen shows only MilkDrop's own box, so the right-click menu and the dialogs move into it while it lasts and come back
   after, so the context menu and dialogs remain accessible in fullscreen. */
document.addEventListener("fullscreenchange", () => { const fs = document.fullscreenElement;
  if(fs && (fs === $("#vizhole") || $("#stack")?.contains?.(fs)) && document.body.classList.contains("pgstage")){
    try{ document.exitFullscreen?.()?.catch?.(() => {}); }catch{}
    if(typeof partyStageSyncBar === "function") partyStageSyncBar();
    return;
  }
  for(const id of ["menu", "setup", "htpchibi", "htphud", "fs_hud", "bg_toast", "ph_arr_bar"]){ const el = $("#" + id); if(!el) continue; const home = id === "fs_hud" ? ($("#wall") || document.body) : document.body; if(fs && !fs.contains(el)) fs.append(el); else if(!fs && el.parentElement !== home) home.append(el); }
  if(fs) fsHudShow(); else if(!fill) fsHudHide();
  if(typeof partyStageSyncBar === "function") partyStageSyncBar();
  if(typeof tvOnFullscreenChange === "function") tvOnFullscreenChange(); else if(typeof tvSyncHud === "function") tvSyncHud(); });

/* ================= display ================= */
const fmt = ms => { ms = Math.max(0, ms||0); const s = Math.floor(ms/1000); return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0"); };
$("#time").onclick = () => showRemaining = !showRemaining;
let marqueeOverride = null, marqueeUntil = 0, mpos = 0, lastM = 0, titleTimer = null, titleText = null;
function flashTitle(t, ms){ titleText = t; clearTimeout(titleTimer); titleTimer = setTimeout(()=>titleText=null, ms || 1200); }
function marqueeText(){
  if(isSpoilerMasked()){
    if(titleText && /^(VOLUME|BALANCE|SIZE):/.test(titleText)) return titleText;
    return "DAYLESS *** MYSTERY TRACK - LISTEN & BUZZ IN ***";
  }
  if(titleText) return titleText;
  if(marqueeOverride && performance.now() < marqueeUntil) return marqueeOverride;
  if(typeof fakeTitle === "object" && fakeTitle && S.track && (!fakeTitle.uri || fakeTitle.uri === S.track.uri)) return fakeTitle.t;
  if(!S.track) return tok ? "DAYAMP *** NOTHING PLAYING — PICK SOMETHING FROM THE PLAYLIST ***" : "DAYAMP *** NOT CONNECTED — CLICK O FOR THE MENU ***";
  return `${S.track.artists} - ${S.track.name} (${fmt(S.dur)})` + simCredit();
}
function simCredit(){ if(!simOn()) return ""; const d = sim.cur, c = d.charts[sim.ci], str = v => typeof v === "string" ? v : "";
  let by = str(d.credit) || str(c.by); if(/^stepgen\b/i.test(by)) by = "StepGen"; if(/^(blank|none|unknown)?$/i.test(by)) by = "";
  return "  ·  CHART: " + c.name + (by ? " BY " + by : "") + (str(d.pack) ? "  ·  PACK: " + str(d.pack) : ""); }
function renderMarquee(now){
  if(skin.font && skinMarquee(now)) return;
  const t = marqueeText(), el = $("#marq"), width = 25;
  if(titleText || t.length <= width){ el.textContent = t; return; }
  if(now - lastM > 160){ lastM = now; mpos++; }
  const loop = t + "  ***  ", i = mpos % loop.length; el.textContent = (loop + loop).slice(i, i + width + 2);
}
function renderPlayInd(){
  const svg = $("#playind"), mode = S.playing ? "play" : (S.pos > 0 ? "pause" : "stop");
  if(svg._m === mode) return; svg._m = mode; svg.dataset.m = mode;
  svg.innerHTML = mode === "play" ? '<path d="M1 0l6 4.5L1 9z" fill="var(--on)"/>' :
    mode === "pause" ? '<rect x="1" y="0" width="2" height="9" fill="var(--acc)"/><rect x="5" y="0" width="2" height="9" fill="var(--acc)"/>' : '<rect x="1" y="1" width="7" height="7" fill="#d02010"/>';
}
const vc = $("#vis").getContext("2d"), bars = new Array(19).fill(0), peaks = new Array(19).fill(0);
let bass = 0;
$("#vis").onclick = () => { visMode = (visMode+1)%3; LS.set("ra_mini", visMode); };
function renderVis(){
  const sv = skin.on && skin.vis;
  vc.clearRect(0,0,76,16);
  if(sv?.bg){ vc.fillStyle = sv.bg; vc.fillRect(0,0,76,16); }
  vc.fillStyle = sv?.dots || T.dim; for(let x=0;x<76;x+=2) for(let y=1;y<16;y+=2) vc.fillRect(x,y,1,1);
  if(an){ an.getByteFrequencyData(fbuf); let b = 0; for(let i=1;i<7;i++) b += fbuf[i]; bass = bass*.6 + (b/6/255)*.4; } else bass *= .9;
  if(visMode === 2) return;
  if(visMode === 0){
    for(let i=0;i<19;i++){
      let v = 0; if(an){ const lo = Math.floor(Math.pow(i/19,2)*120)+1, hi = Math.floor(Math.pow((i+1)/19,2)*120)+2; for(let k=lo;k<hi;k++) v = Math.max(v, fbuf[k]); v = v/255*16*(1+i/30); }
      bars[i] = v > bars[i] ? v : Math.max(0, bars[i]-1.1); peaks[i] = bars[i] >= peaks[i] ? bars[i] : Math.max(0, peaks[i]-.25);
      const h = Math.min(16, Math.round(bars[i])), x = i*4;
      if(sv?.spec){ for(let y = 0; y < h; y++){ vc.fillStyle = sv.spec[Math.min(15, 15 - y)]; vc.fillRect(x, 15 - y, 3, 1); } }
      else { vc.fillStyle = visGrad; vc.fillRect(x, 16-h, 3, h); }
      if(peaks[i] > .5){ vc.fillStyle = sv?.peak || T.cur; vc.fillRect(x, Math.max(0, 15-Math.round(peaks[i])), 3, 1); }
    }
  } else {
    if(an) an.getByteTimeDomainData(tbuf); vc.fillStyle = sv?.scope || T.vis[1]; let prev = 8;
    for(let x=0;x<76;x++){ const y = an ? Math.max(0, Math.min(15, Math.round(8 + (tbuf[x*5]-128)/128*14))) : 8; vc.fillRect(x, Math.min(prev,y), 1, Math.max(1, Math.abs(y-prev))); prev = y; }
  }
}
/* MilkDrop is drawn on an even beat of the display's own frames, at the fastest beat the preset on screen can hold:
   every frame, every 2nd, 3rd ... down to about 60 a second (on a 240 Hz display: 240, 120, 80 or 60). Drawing a heavy
   preset on every frame makes it drop frames unevenly, which reads as lag; drawing a light one at 60 on a fast display
   reads as low quality. Each preset starts on the beat in use, is slowed when its draws come late, and is tried one
   step faster after a few steady seconds; a beat that failed for a preset is not tried again for it. The display's
   rate is taken from the fast end of recent frame gaps, so a slow stretch cannot talk it down. */
const pace = { drawn:0, k:0, gaps:[], last:0, hz:0, every:1, lvl:2, dg:[], good:0, fail:new Map(Object.entries(plainObj(LS.get("ra_pace2"))).filter(e => Array.isArray(e[1]) && e[1][0] >= 1 && e[1][0] <= 8 && Date.now() - e[1][1] < 3*864e5)), name:null };
/* What a preset could not hold is remembered as [beat, when], but not for ever: one bad minute (the PC busy with
   something else) used to mark a preset slow for good, and a new preset inherited the slow beat of the one before it.
   Now a mark is believed for ten minutes, kept three days, and every preset starts from its own record. */
LS.del("ra_pace"); const paceFail = name => { const f = pace.fail.get(name); return f && Date.now() - f[1] < 6e5 ? f[0] : 0; }; let vizFull = !!LS.get("ra_vfull");
function paceTick(now){
  if(pace.last){ const g = now - pace.last; if(g > 0 && g < 100){ pace.gaps.push(g); if(pace.gaps.length > 240) pace.gaps.shift(); } } pace.last = now;
  if(pace.gaps.length >= 40 && ++pace.k % 120 === 1){ const s = [...pace.gaps].sort((a, b) => a - b); pace.hz = Math.max(pace.hz*.98, 1000/s[Math.floor(s.length*.15)]); }
  if(vizFull || !pace.hz){ pace.every = 1; return true; }
  const max = Math.max(1, Math.round(pace.hz/60)), name = presetNames[pIdx];
  if(name !== pace.name){ pace.name = name; pace.dg.length = 0; pace.good = 0; const f = pace.fail.get(name); pace.lvl = paceFail(name) ? paceFail(name) + 1 : f ? f[0] : Math.min(2, max); }   /* an old mark: start on the beat that failed and see if it holds today */
  pace.every = pace.lvl = Math.max(1, Math.min(max, pace.lvl));
  const one = 1000/pace.hz, T = pace.every*one, g = now - pace.drawn; if(g < T - one/2) return false;   /* by the clock, not by counting calls: a slow draw swallows display frames, and counted calls would then land late */
  pace.drawn = now;
  if(now - lastSwitch > 3500 && g < 200){ pace.dg.push(g);   /* not while two presets blend: that costs double and says nothing about either */
    if(pace.dg.length >= 60){ const s = [...pace.dg].sort((a, b) => a - b), late = s[53] > T + one*.6, steady = s[54] <= T + one*.3; pace.dg.length = 0;
      if(late && pace.lvl < max){ pace.fail.set(name, [Math.max(paceFail(name), pace.lvl), Date.now()]); pace.lvl++; pace.good = 0; if(pace.fail.size > 3000) pace.fail.delete(pace.fail.keys().next().value); LS.set("ra_pace2", Object.fromEntries(pace.fail)); }
      else if(steady && ++pace.good >= 3 && pace.lvl > 1 && paceFail(name) < pace.lvl - 1){ pace.lvl--; pace.good = 0; }
      else if(!steady) pace.good = 0; } }
  return true;
}
function frame(now){
  const p = curPos(), shown = seeking ? seekPreview : p;
  const masked = isSpoilerMasked();
  const rem = showRemaining && !masked;
  const tv = (rem ? "-" : "") + fmt(rem ? S.dur - shown : shown); if(tv !== frame._tv){ $("#tval").textContent = frame._tv = tv; if(skin.on) skinTime(tv); }
  if(skin.on) skinFrame();
  $("#time").style.opacity = (!S.playing && S.pos > 0 && Math.floor(now/500)%2) ? 0 : 1;
  if(!seeking) setPosKnob(!masked && S.dur ? p/S.dur : 0);
  $("#pos .knob").style.display = !masked && S.dur ? "block" : "none";
  renderMarquee(now); renderPlayInd(); renderVis(); if(typeof tickLyrics === "function") tickLyrics(p);
  const sngStage = document.body.classList.contains("sngstage");
  const pgStage = document.body.classList.contains("pgstage");
  if((vis.sng || sngStage) && typeof singTick === "function") singTick(now);
  const stepActive = vis.stp || stage || (typeof dayBandOn === "function" && dayBandOn());
  if(typeof drawAtlas === "function") drawAtlas(now); if(stepActive && typeof stepTick === "function") stepTick(now);
  if(stepActive && typeof padPoll === "function") padPoll(now);
  const onStage = stage || sngStage || pgStage || document.body.classList.contains("vpstage");
  const under = cyber.on && !onStage && !mgb.fightOn;   /* the neon city covers the wallpaper: skip drawing hidden layers behind it */
  const fsEl = typeof document !== "undefined" ? document.fullscreenElement : null;
  const vizholeFs = !!(fsEl && fsEl === $("#vizhole"));
  const wallShowing = !!(mgb.fightOn || onStage || wall || fill || (fsEl && fsEl === $("#wall"))) && !vizholeFs;
  const milkWanted = !wallShowing || ((!ph.on || (typeof photoMilkActive === "function" && photoMilkActive())) && !mgb.on);
  if(viz && vizGl?.isContextLost?.()){ viz = null; vizGl = null; setTimeout(() => initViz(true), 200); }
  if(wallShowing && mgb.on && !under) mugenTick(now);
  else {
    if(wallShowing && ph.on && !under) photoTick(now);
    if(milkWanted && viz && (pip || ((vis.viz || wallShowing || vizholeFs) && !under)) && paceTick(now)){   /* with the wallpaper on, MilkDrop's canvas lives under the city */ try{ viz.render(); if(calm) outLim.step($("#mdc"), $("#mdo")); flatWatch(now); }catch(e){ console.warn(e); }
      if(pip) pipFrame(now);
      if((vizMode === "auto" || vizMode === "favs") && now - lastSwitch > 25000) setPreset(rndPick()); }
    else if(milkWanted && viz2d && !viz && (pip || ((vis.viz || wallShowing || vizholeFs) && !under)) && now - viz2dAt >= 33){
      renderViz2d(now); if(pip) pipFrame(now);
    }
  }
  if(typeof photoStudioPreviewMilkTick === "function") photoStudioPreviewMilkTick(now);
  mugenBuddiesTick(now);
  if(fill && fsHudActive() && !($("#fs_hud")?.classList.contains("dim")) && now % 500 < 20) fsHudSync();
  if(typeof idle === "boolean" && idle && typeof tvFrame === "function") tvFrame(now);
  vizSurfTick(now);
  $("#wob").style.transform = fx.wobble && bass > .02 ? `scale(${1+bass*.035}) rotate(${(Math.sin(now/260)*bass*1.2).toFixed(3)}deg)` : "";
  if(S.playing && S.dur && p >= S.dur - 50 && !frame._q){ frame._q = true; setTimeout(()=>{ frame._q=false; poll(); }, 900); }
  requestAnimationFrame(frame);
}

