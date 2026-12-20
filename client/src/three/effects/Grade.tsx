import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useExperience } from '@/store/experience';
import { QUALITY } from '@/three/core/quality';

/**
 * The photographic finish: light bleeding from bright windows, a film-like
 * tone curve, slight edge falloff. Every tier runs it, because the glass
 * blends correctly only in linear light, before tone mapping. Everything but
 * the bloom compiles into a single pass.
 */
export function Grade() {
  const quality = useExperience((s) => s.quality);
  const { bloom, multisampling } = QUALITY[quality];
  return (
    <EffectComposer key={quality} multisampling={multisampling} enableNormalPass={false}>
      <Bloom
        mipmapBlur
        intensity={bloom ? 0.35 : 0}
        levels={bloom ? 7 : 1}
        luminanceThreshold={1.1}
        luminanceSmoothing={0.3}
        radius={0.72}
      />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <HueSaturation saturation={0.16} />
      <BrightnessContrast contrast={0.1} />
      <Vignette offset={0.2} darkness={0.3} />
    </EffectComposer>
  );
}
