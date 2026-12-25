// Skin and undercoat with a cheap subsurface approximation for ears, nose and paw pads.
Shader "KdmvPets/Skin SSS"
{
    Properties
    {
        _BaseMap ("Albedo", 2D) = "white" {}
        _ThinMap ("Thinness (R): 1 ears, 0.6 nose/pads, 0 body", 2D) = "black" {}
        _ScatterColor ("Scatter colour", Color) = (1, 0.35, 0.25, 1)
        _Wrap ("Light wrap", Range(0, 1)) = 0.5
        _Transmission ("Back light strength", Range(0, 3)) = 1.2
        _Distortion ("Back light distortion", Range(0, 1)) = 0.3
        _Power ("Back light focus", Range(1, 12)) = 4
        _Smoothness ("Smoothness (nose is wet)", Range(0, 1)) = 0.35
    }
    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" "RenderType" = "Opaque" }
        Pass
        {
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            TEXTURE2D(_ThinMap); SAMPLER(sampler_ThinMap);
            CBUFFER_START(UnityPerMaterial)
                float4 _ScatterColor;
                float _Wrap, _Transmission, _Distortion, _Power, _Smoothness;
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
                o.positionWS = TransformObjectToWorld(input.positionOS.xyz);
                o.normalWS = TransformObjectToWorldNormal(input.normalOS);
                o.uv = input.uv;
                o.positionCS = TransformWorldToHClip(o.positionWS);
                return o;
            }

            half4 Frag(Varyings input) : SV_Target
            {
                float3 n = normalize(input.normalWS);
                float3 v = GetWorldSpaceNormalizeViewDir(input.positionWS);
                Light light = GetMainLight(TransformWorldToShadowCoord(input.positionWS));
                half3 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, input.uv).rgb;
                float thin = SAMPLE_TEXTURE2D(_ThinMap, sampler_ThinMap, input.uv).r;

                float ndl = dot(n, light.direction);
                float wrap = saturate((ndl + _Wrap) / (1.0 + _Wrap));
                // Red bleeds into the shadow edge, only where the skin is thin.
                float3 bleed = _ScatterColor.rgb * saturate(wrap - saturate(ndl)) * thin;
                // Light from behind coming through the ear. Ignores most self-shadow, or it would never show.
                float back = pow(saturate(dot(v, -normalize(light.direction + n * _Distortion))), _Power);
                float3 through = _ScatterColor.rgb * back * _Transmission * thin * lerp(1.0, light.shadowAttenuation, 0.2);

                float3 h = normalize(light.direction + v);
                float spec = pow(saturate(dot(n, h)), exp2(10.0 * _Smoothness + 1.0)) * _Smoothness;

                float3 diffuse = SampleSH(n) + light.color * (saturate(ndl) * light.shadowAttenuation + bleed);
                float3 color = albedo * diffuse + light.color * (through * albedo + spec * light.shadowAttenuation);
                return half4(color, 1);
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/SHADOWCASTER"
        UsePass "Universal Render Pipeline/Lit/DEPTHONLY"
    }
}
