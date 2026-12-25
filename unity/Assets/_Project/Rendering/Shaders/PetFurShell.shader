// Shell fur for URP. One material instance per shell (see FurShells.cs).
// Alpha-to-coverage is done by hand with SV_Coverage so the framebuffer alpha stays 1:
// the built-in AlphaToMask would also write the fractional alpha, and the desktop would show through.
Shader "KdmvPets/Fur Shell"
{
    Properties
    {
        _BaseMap ("Coat colour", 2D) = "white" {}
        _LengthMask ("Fur length (R): 0 on nose, eyes, pads", 2D) = "white" {}
        _Length ("Length (world units)", Float) = 0.02
        _Density ("Strands across UV", Float) = 600
        _Thickness ("Strand thickness", Range(0.1, 1)) = 0.8
        _RootAO ("Root occlusion", Range(0, 1)) = 0.45
        _TipLight ("Tip rim light", Range(0, 1)) = 0.3
        [HideInInspector] _Layer ("Layer", Range(0, 1)) = 0
    }
    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "AlphaTest" "RenderType" = "TransparentCutout" }
        Pass
        {
            Tags { "LightMode" = "UniversalForward" }
            ZWrite On
            Cull Back

            HLSLPROGRAM
            #pragma target 5.0
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            TEXTURE2D(_LengthMask); SAMPLER(sampler_LengthMask);
            CBUFFER_START(UnityPerMaterial)
                float _Length, _Density, _Thickness, _RootAO, _TipLight, _Layer;
                float4 _FurForce; // world-space sway, set by FurShells.cs
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float3 normalWS : TEXCOORD1;
                float2 uv : TEXCOORD2;
            };

            Varyings Vert(Attributes input)
            {
                Varyings o;
                float3 positionWS = TransformObjectToWorld(input.positionOS.xyz);
                float3 normalWS = TransformObjectToWorldNormal(input.normalOS);
                float mask = SAMPLE_TEXTURE2D_LOD(_LengthMask, sampler_LengthMask, input.uv, 0).r;
                float h = _Layer;
                // Roots stay put, tips bend most: displacement grows with h squared.
                positionWS += (normalWS * (_Length * h) + _FurForce.xyz * (h * h)) * mask;
                o.positionWS = positionWS;
                o.normalWS = normalWS;
                o.uv = input.uv;
                o.positionCS = TransformWorldToHClip(positionWS);
                return o;
            }

            float Hash(float2 p) { return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }

            half4 Frag(Varyings input, out uint coverage : SV_Coverage) : SV_Target
            {
                float2 grid = input.uv * _Density;
                float2 cell = floor(grid);
                float strandHeight = lerp(0.35, 1.0, Hash(cell));
                float2 fromCentre = frac(grid) - 0.5;
                float radius = _Thickness * 0.7 * (1.0 - _Layer / strandHeight); // tapers to the tip
                float edge = max(fwidth(grid.x), fwidth(grid.y));
                float alpha = saturate((radius - length(fromCentre)) / max(edge, 1e-4) + 0.5);
                // Far away, strands are smaller than a pixel: fall back to average coverage, no shimmer.
                alpha = lerp(alpha, saturate((1.0 - _Layer) * _Thickness), saturate(edge - 0.5));
                alpha *= step(_Layer, strandHeight);
                alpha *= step(0.01, SAMPLE_TEXTURE2D(_LengthMask, sampler_LengthMask, input.uv).r);

                uint samples = GetRenderTargetSampleCount();
                float noise = InterleavedGradientNoise(input.positionCS.xy, 0);
                uint covered = min(samples, (uint)floor(alpha * samples + noise));
                clip((float)covered - 0.5);
                coverage = (1u << covered) - 1u;

                float3 n = normalize(input.normalWS);
                float3 v = GetWorldSpaceNormalizeViewDir(input.positionWS);
                Light light = GetMainLight(TransformWorldToShadowCoord(input.positionWS));
                float wrap = saturate((dot(n, light.direction) + 0.4) / 1.4); // fur scatters past the terminator
                float ao = lerp(_RootAO, 1.0, _Layer);
                float rim = pow(1.0 - saturate(dot(n, v)), 3.0) * _TipLight * _Layer;
                half3 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv).rgb;
                half3 lit = SampleSH(n) + light.color * light.shadowAttenuation * (wrap + rim);
                return half4(albedo * lit * ao, 1); // alpha 1: coverage decides transparency
            }
            ENDHLSL
        }
    }
}
