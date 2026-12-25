// One-pass eye: iris parallax under a clear cornea, sharp highlights and a wet lower rim.
// UVs: front planar projection with the iris centred at (0.5, 0.5).
Shader "KdmvPets/Eye"
{
    Properties
    {
        _BaseMap ("Sclera and iris", 2D) = "white" {}
        _IrisRadius ("Iris radius (UV)", Range(0.05, 0.5)) = 0.25
        _IrisDepth ("Iris depth", Range(0, 0.15)) = 0.06
        _Roughness ("Cornea roughness", Range(0, 0.3)) = 0.05
        _Reflect ("Environment reflection", Range(0, 2)) = 1
        _Catchlight ("Catchlight direction (view space)", Vector) = (-0.35, 0.45, 0.8, 0)
        _TearRadius ("Wet rim radius (UV)", Range(0.2, 0.6)) = 0.4
        _TearStrength ("Wet rim strength", Range(0, 2)) = 0.8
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
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            CBUFFER_START(UnityPerMaterial)
                float4 _Catchlight;
                float _IrisRadius, _IrisDepth, _Roughness, _Reflect, _TearRadius, _TearStrength;
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float4 tangentOS : TANGENT; float2 uv : TEXCOORD0; };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float3 normalWS : TEXCOORD1;
                float3 tangentWS : TEXCOORD2;
                float3 bitangentWS : TEXCOORD3;
                float2 uv : TEXCOORD4;
            };

            Varyings Vert(Attributes input)
            {
                Varyings o;
                VertexNormalInputs basis = GetVertexNormalInputs(input.normalOS, input.tangentOS);
                o.positionWS = TransformObjectToWorld(input.positionOS.xyz);
                o.normalWS = basis.normalWS;
                o.tangentWS = basis.tangentWS;
                o.bitangentWS = basis.bitangentWS;
                o.uv = input.uv;
                o.positionCS = TransformWorldToHClip(o.positionWS);
                return o;
            }

            half4 Frag(Varyings input) : SV_Target
            {
                float3 n = normalize(input.normalWS);
                float3 v = GetWorldSpaceNormalizeViewDir(input.positionWS);
                float3 viewTS = float3(dot(v, input.tangentWS), dot(v, input.bitangentWS), dot(v, n));

                // Parallax: the iris sits below the cornea, so it shifts as you look from the side.
                float2 centred = input.uv - 0.5;
                float iris = 1.0 - smoothstep(_IrisRadius * 0.92, _IrisRadius, length(centred));
                float bowl = saturate(1.0 - dot(centred, centred) / (_IrisRadius * _IrisRadius));
                float2 uv = input.uv - viewTS.xy / max(viewTS.z, 0.35) * (_IrisDepth * bowl * iris);
                half3 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv).rgb;

                Light light = GetMainLight(TransformWorldToShadowCoord(input.positionWS));
                float shade = light.shadowAttenuation;
                // Light through the cornea brightens the side of the iris opposite the source.
                float2 lightTS = float2(dot(light.direction, input.tangentWS), dot(light.direction, input.bitangentWS));
                float caustic = iris * saturate(dot(-lightTS, centred / _IrisRadius)) * 0.6;
                float3 color = albedo * (SampleSH(n) + light.color * shade * (saturate(dot(n, light.direction)) + caustic));

                // Cornea layer: glossy whatever lies below it.
                float fresnel = 0.04 + 0.96 * pow(1.0 - saturate(dot(n, v)), 5.0);
                color += GlossyEnvironmentReflection(reflect(-v, n), _Roughness, 1.0) * fresnel * _Reflect;
                float sun = pow(saturate(dot(n, normalize(light.direction + v))), 600.0) * 4.0;
                color += light.color * sun * shade;
                // A desktop pet has no room to reflect, so add one catchlight that follows the camera.
                float3 nVS = TransformWorldToViewDir(n, true);
                color += smoothstep(0.985, 0.995, dot(nVS, normalize(_Catchlight.xyz))) * 0.9;

                // Tear line: a thin bright meniscus along the lower lid, darkening just outside it.
                float r = length(centred);
                float lower = smoothstep(0.0, -0.15, centred.y);
                float rim = smoothstep(0.02, 0.0, abs(r - _TearRadius)) * lower;
                color *= 1.0 - 0.45 * smoothstep(_TearRadius, _TearRadius + 0.1, r);
                color += rim * _TearStrength * (0.15 + pow(saturate(dot(n, normalize(light.direction + v))), 40.0));
                return half4(color, 1);
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/SHADOWCASTER"
        UsePass "Universal Render Pipeline/Lit/DEPTHONLY"
    }
}
