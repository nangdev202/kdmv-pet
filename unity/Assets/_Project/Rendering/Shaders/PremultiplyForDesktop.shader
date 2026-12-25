// Last full-screen pass for a transparent window (Linear colour space).
// Unity premultiplies in linear light, Windows composes in sRGB: without this, soft edges glow.
// Use with a Full Screen Pass Renderer Feature, After Rendering Post Processing.
Shader "KdmvPets/Premultiply For Desktop"
{
    Properties
    {
        _GlowToAlpha ("Make bloom visible on the desktop", Range(0, 1)) = 1
    }
    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }
        Pass
        {
            ZWrite Off
            ZTest Always
            Cull Off
            Blend Off

            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            float _GlowToAlpha;

            half4 Frag(Varyings input) : SV_Target
            {
                float4 c = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_PointClamp, input.texcoord);
                // Bloom adds colour but no alpha: give it some, or it turns into a washed-out haze.
                float brightest = saturate(max(c.r, max(c.g, c.b)));
                float alpha = saturate(lerp(c.a, max(c.a, brightest), _GlowToAlpha));
                if (alpha < 0.5 / 255.0) return half4(0, 0, 0, 0);
                float3 straight = saturate(c.rgb / alpha);
                return half4(SRGBToLinear(LinearToSRGB(straight) * alpha), alpha);
            }
            ENDHLSL
        }
    }
}
