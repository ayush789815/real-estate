import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode, type BloomEffect } from 'postprocessing';
import { useExperience } from '@/store/experience';
import { QUALITY } from '@/three/core/quality';

/**
 * The photographic finish: light bleeding from bright windows, a film-like
 * tone curve, slight edge falloff. Every tier runs it, because the glass
 * blends correctly only in linear light, before tone mapping. Everything but
 * the bloom compiles into a single pass.
 */
const halve = (bloom: BloomEffect | null): void => {
  // The glow is blurred anyway, so finding what is bright can happen at half size.
  if (bloom) bloom.luminancePass.resolution.scale = 0.5;
};

export function Grade() {
  const quality = useExperience((s) => s.quality);
  const { bloom, multisampling } = QUALITY[quality];
  return (
    <EffectComposer key={quality} multisampling={multisampling} enableNormalPass={false}>
      {/* Left out rather than set to nothing: it would still cost its passes. */}
      <>{bloom && <Bloom ref={halve} mipmapBlur intensity={0.35} levels={7} luminanceThreshold={1.1} luminanceSmoothing={0.3} radius={0.72} />}</>
      <ToneMapping mode={ToneMappingMode.AGX} />
      <HueSaturation saturation={0.16} />
      <BrightnessContrast contrast={0.1} />
      <Vignette offset={0.2} darkness={0.3} />
    </EffectComposer>
  );
}
