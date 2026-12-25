// Turns the player window into a desktop pet overlay. Does nothing in the Editor or off Windows.
// Hotkeys (work even without focus):  Ctrl+Alt+F9 overlay on/off   Ctrl+Alt+F10 quit
// Safe start: hold Shift while launching, or pass -normalwindow.
using System;
using System.Collections;
using UnityEngine;
#if PET_URP
using UnityEngine.Rendering.Universal;
#endif
#if PET_HDRP
using UnityEngine.Rendering.HighDefinition;
#endif

namespace KdmvPets.Desktop
{
    [DefaultExecutionOrder(-100)]
    public sealed class TransparentWindowManager : MonoBehaviour
    {
        // Some fields and events are only used in a Windows player: keep the Editor console quiet.
#pragma warning disable 0067, 0169, 0414, 0649
        [SerializeField] private Camera petCamera;
        [SerializeField] private Vector2Int windowSize = new Vector2Int(900, 700);
        [SerializeField, Range(30, 240)] private int targetFrameRate = 60;
        [Tooltip("URP only. Needs 'Alpha Processing' enabled in the URP asset, or the background turns opaque.")]
        [SerializeField] private bool keepUrpPostProcessing;

        public bool IsOverlayActive { get; private set; }
        public event Action<bool> OverlayChanged;

#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
        private const int VK_SHIFT = 0x10, VK_CONTROL = 0x11, VK_ALT = 0x12, VK_F9 = 0x78, VK_F10 = 0x79;

        internal Win32Window Window { get; private set; }

        private bool f9WasDown, busy;
        private float nextTopmost;
        private int lastWidth, lastHeight;
        private CameraClearFlags savedFlags;
        private Color savedColor;
        private bool savedHdr;

        private IEnumerator Start()
        {
            if (petCamera == null) petCamera = Camera.main;
            if (petCamera == null)
            {
                Debug.LogError("[DesktopPet] No camera assigned.");
                yield break;
            }
            Application.runInBackground = true;
            QualitySettings.vSyncCount = 0;
            Application.targetFrameRate = targetFrameRate;

            bool safeStart = Win32Window.IsKeyDown(VK_SHIFT)
                || Array.IndexOf(Environment.GetCommandLineArgs(), "-normalwindow") >= 0;
            if (SystemInfo.graphicsDeviceType != UnityEngine.Rendering.GraphicsDeviceType.Direct3D11)
            {
                Debug.LogError("[DesktopPet] Transparency needs Direct3D11. Run Tools > Desktop Pet > Apply Build Settings.");
                yield break;
            }
            if (!safeStart) yield return Enable();
        }

        private IEnumerator Enable()
        {
            busy = true;
            Screen.SetResolution(windowSize.x, windowSize.y, FullScreenMode.Windowed);
            yield return null; // Unity applies the resolution over the next frames and resets window styles
            yield return null;

            if (Window == null) Window = Win32Window.FindOwn("UnityWndClass");
            if (Window == null || !Window.MakeOverlay())
            {
                Debug.LogError("[DesktopPet] Could not set up the overlay window; staying windowed.");
                busy = false;
                yield break;
            }
            ApplyTransparentCamera();
            lastWidth = Screen.width;
            lastHeight = Screen.height;
            IsOverlayActive = true;
            busy = false;
            OverlayChanged?.Invoke(true);
        }

        public void Disable()
        {
            if (!IsOverlayActive) return;
            IsOverlayActive = false;
            OverlayChanged?.Invoke(false);
            Window.Restore();
            petCamera.clearFlags = savedFlags;
            petCamera.backgroundColor = savedColor;
            petCamera.allowHDR = savedHdr;
        }

        private void ApplyTransparentCamera()
        {
            savedFlags = petCamera.clearFlags;
            savedColor = petCamera.backgroundColor;
            savedHdr = petCamera.allowHDR;

            petCamera.clearFlags = CameraClearFlags.SolidColor;
            petCamera.backgroundColor = new Color(0f, 0f, 0f, 0f); // DWM expects premultiplied black
            petCamera.allowHDR = false; // the default 32-bit HDR target has no alpha channel
#if PET_URP
            var urp = petCamera.GetUniversalAdditionalCameraData();
            urp.renderPostProcessing = keepUrpPostProcessing;
#endif
#if PET_HDRP
            // Also required in the HDRP Asset: colour AND post-process buffer formats R16G16B16A16.
            var hdrp = petCamera.GetComponent<HDAdditionalCameraData>();
            if (hdrp != null)
            {
                hdrp.clearColorMode = HDAdditionalCameraData.ClearColorMode.Color;
                hdrp.backgroundColorHDR = Color.clear;
                petCamera.allowHDR = savedHdr; // HDRP manages its own buffers
            }
#endif
        }

        private void Update()
        {
            if (Window == null || busy) return;

            bool chord = Win32Window.IsKeyDown(VK_CONTROL) && Win32Window.IsKeyDown(VK_ALT);
            if (chord && Win32Window.IsKeyDown(VK_F10)) Application.Quit();
            bool f9 = chord && Win32Window.IsKeyDown(VK_F9);
            if (f9 && !f9WasDown)
            {
                if (IsOverlayActive) Disable();
                else StartCoroutine(Enable());
            }
            f9WasDown = f9;

            if (!IsOverlayActive) return;
            // A resolution or DPI change makes Unity rewrite the window styles: apply them again.
            if (Screen.width != lastWidth || Screen.height != lastHeight)
            {
                Disable();
                windowSize = new Vector2Int(Screen.width, Screen.height);
                StartCoroutine(Enable());
                return;
            }
            if (Time.unscaledTime >= nextTopmost)
            {
                nextTopmost = Time.unscaledTime + 2f;
                Window.KeepOnTop();
            }
        }

        private void OnDestroy() => Disable();
        private void OnApplicationQuit() => Disable();
#else
        private void Start() => Debug.Log("[DesktopPet] Overlay window is only active in a Windows build.");
        public void Disable() { }
#endif
    }
}
