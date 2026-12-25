// Lets clicks fall through to the desktop unless the cursor is over the pet or the pet's UI.
// The pet needs colliders (capsules on the bones work well) on the layers in `solidLayers`.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;

namespace KdmvPets.Desktop
{
    [RequireComponent(typeof(TransparentWindowManager))]
    public sealed class ClickThroughController : MonoBehaviour
    {
        // These fields are only read in a Windows player: keep the Editor console quiet.
#pragma warning disable 0169, 0414
        [SerializeField] private Camera petCamera;
        [SerializeField] private LayerMask solidLayers = ~0;
        [SerializeField] private float maxDistance = 100f;
        [Tooltip("Seconds the window stays clickable after the cursor leaves the pet, to stop flicker at edges.")]
        [SerializeField] private float releaseDelay = 0.08f;

        /// <summary>Cursor in Unity screen pixels, also outside the window. Feed gaze tracking from this.</summary>
        public Vector2 CursorPosition { get; private set; }
        public bool IsOverSolid { get; private set; }

#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
        private const int VK_LBUTTON = 0x01, VK_RBUTTON = 0x02;

        private readonly List<RaycastResult> uiHits = new List<RaycastResult>();
        private TransparentWindowManager manager;
        private PointerEventData pointer;
        private float solidUntil;
        private bool wasDown, holding;

        private void Awake()
        {
            manager = GetComponent<TransparentWindowManager>();
            if (petCamera == null) petCamera = Camera.main;
        }

        // After animation, so colliders match what is on screen.
        private void LateUpdate()
        {
            if (!manager.IsOverlayActive || petCamera == null) return;
            Win32Window window = manager.Window;
            Win32Window.Point cursor;
            int width, height;
            // Unity's input system gets no mouse events while we are click-through, so ask Windows.
            if (!window.TryGetCursor(out cursor, out width, out height))
            {
                window.SetClickThrough(false); // fail towards a window you can still use
                return;
            }
            CursorPosition = new Vector2(cursor.X * (float)Screen.width / width,
                (height - cursor.Y) * (float)Screen.height / height);

            bool inside = cursor.X >= 0 && cursor.Y >= 0 && cursor.X < width && cursor.Y < height;
            IsOverSolid = inside && (HitsCollider() || HitsUi());
            if (IsOverSolid) solidUntil = Time.unscaledTime + releaseDelay;

            // A drag that began on the pet stays ours until the button is released.
            bool down = Win32Window.IsKeyDown(VK_LBUTTON) || Win32Window.IsKeyDown(VK_RBUTTON);
            if (down && !wasDown) holding = !window.IsClickThrough;
            if (!down) holding = false;
            wasDown = down;

            window.SetClickThrough(!holding && Time.unscaledTime >= solidUntil);
        }

        private bool HitsCollider()
        {
            Physics.SyncTransforms(); // animated colliders would otherwise lag until the next physics step
            return Physics.Raycast(petCamera.ScreenPointToRay(CursorPosition), maxDistance, solidLayers,
                QueryTriggerInteraction.Collide);
        }

        private bool HitsUi()
        {
            EventSystem events = EventSystem.current;
            if (events == null) return false;
            if (pointer == null) pointer = new PointerEventData(events);
            pointer.position = CursorPosition;
            uiHits.Clear();
            events.RaycastAll(pointer, uiHits);
            return uiHits.Count > 0;
        }

        private void OnDisable()
        {
            if (manager != null && manager.Window != null) manager.Window.SetClickThrough(false);
        }
#endif
    }
}
