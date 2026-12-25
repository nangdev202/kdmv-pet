// Player settings the overlay depends on. Run once from the menu; it changes project settings.
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace KdmvPets.Desktop.Editor
{
    public static class DesktopBuildSettings
    {
        [MenuItem("Tools/Desktop Pet/Apply Build Settings")]
        public static void Apply()
        {
            const BuildTarget target = BuildTarget.StandaloneWindows64;
            PlayerSettings.SetUseDefaultGraphicsAPIs(target, false);
            PlayerSettings.SetGraphicsAPIs(target, new[] { GraphicsDeviceType.Direct3D11 });
            PlayerSettings.useFlipModelSwapchain = false; // flip model cannot be transparent this way
            PlayerSettings.preserveFramebufferAlpha = true;
            PlayerSettings.runInBackground = true;
            PlayerSettings.fullScreenMode = FullScreenMode.Windowed;
            PlayerSettings.resizableWindow = false;
            AssetDatabase.SaveAssets();
            Debug.Log("[DesktopPet] Build settings applied. Check the URP/HDRP asset's alpha options too.");
        }
    }
}
