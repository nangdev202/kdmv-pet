// Shadow catcher for a transparent window: writes only darkness with alpha.
// Real main-light shadow plus a soft blob under each paw (positions from ContactShadow.cs).
Shader "KdmvPets/Contact Shadow"
{
    Properties
    {
        _ShadowStrength ("Cast shadow strength", Range(0, 1)) = 0.35
        _PawStrength ("Paw contact strength", Range(0, 1)) = 0.55
        _PawRadius ("Paw radius (world units)", Float) = 0.07
        _FadeHeight ("Contact fades by this height", Float) = 0.12
    }
    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-100" "RenderType" = "Transparent" }
        Pass
        {
            Tags { "LightMode" = "UniversalForward" }
            // Premultiplied: colour and alpha composed the same way, so the desktop edge stays clean.
            Blend One OneMinusSrcAlpha, One OneMinusSrcAlpha
            ZWrite Off
            Offset -1, -1

            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float _ShadowStrength, _PawStrength, _PawRadius, _FadeHeight;
            CBUFFER_END
            float4 _Paws[4]; // world position of each paw

            struct Attributes { float4 positionOS : POSITION; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float3 positionWS : TEXCOORD0; float2 uv : TEXCOORD1; };

            Varyings Vert(Attributes input)
            {
                Varyings o;
                o.positionWS = TransformObjectToWorld(input.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.positionWS);
                o.uv = input.uv;
                return o;
            }

            half4 Frag(Varyings input) : SV_Target
            {
                Light light = GetMainLight(TransformWorldToShadowCoord(input.positionWS));
                float clear = 1.0 - (1.0 - light.shadowAttenuation) * _ShadowStrength;
                for (int i = 0; i < 4; i++)
                {
                    float d = length(input.positionWS.xz - _Paws[i].xz) / _PawRadius;
                    float lift = saturate((_Paws[i].y - input.positionWS.y) / _FadeHeight);
                    clear *= 1.0 - exp(-d * d) * (1.0 - lift) * _PawStrength;
                }
                // Never let the quad's border show on the desktop.
                float edge = 1.0 - smoothstep(0.6, 1.0, length(input.uv - 0.5) * 2.0);
                float alpha = (1.0 - clear) * edge;
                alpha += (InterleavedGradientNoise(input.positionCS.xy, 0) - 0.5) / 255.0 * step(0.002, alpha);
                return half4(0, 0, 0, alpha);
            }
            ENDHLSL
        }
    }
}
