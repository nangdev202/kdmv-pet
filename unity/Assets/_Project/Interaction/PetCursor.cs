// One source for the mouse: the Windows cursor in a desktop build (also outside the window),
// the Input System mouse in the Editor.
using KdmvPets.Desktop;
using UnityEngine;
using UnityEngine.InputSystem;

namespace KdmvPets.Pet
{
    [DefaultExecutionOrder(-50)]
    public sealed class PetCursor : MonoBehaviour
    {
        [SerializeField] private Camera petCamera;
        [SerializeField] private ClickThroughController clickThrough;
        [SerializeField] private float movingPixels = 3f;
        [SerializeField] private float forgetAfter = 4f;

        public Vector2 ScreenPosition { get; private set; }
        public bool IsMoving => Time.time - lastMoved < forgetAfter;
        public Camera Camera => petCamera;

        private float lastMoved = -999f;

        private void Update()
        {
            Vector2 position = ScreenPosition;
#if UNITY_STANDALONE_WIN && !UNITY_EDITOR
            if (clickThrough != null) position = clickThrough.CursorPosition;
            else if (Mouse.current != null) position = Mouse.current.position.ReadValue();
#else
            if (Mouse.current != null) position = Mouse.current.position.ReadValue();
#endif
            if ((position - ScreenPosition).sqrMagnitude > movingPixels * movingPixels) lastMoved = Time.time;
            ScreenPosition = position;
        }

        /// <summary>Where the cursor ray meets a plane facing the camera, a little in front of `subject`.</summary>
        public bool TryGetPointNear(Vector3 subject, float towardsCamera, out Vector3 point)
        {
            Vector3 normal = (petCamera.transform.position - subject).normalized;
            Ray ray = petCamera.ScreenPointToRay(ScreenPosition);
            float distance;
            bool hit = new Plane(normal, subject + normal * towardsCamera).Raycast(ray, out distance);
            point = hit ? ray.GetPoint(distance) : subject;
            return hit;
        }

        public bool TryGetFloorPoint(float floorY, out Vector3 point)
        {
            Ray ray = petCamera.ScreenPointToRay(ScreenPosition);
            float distance;
            bool hit = new Plane(Vector3.up, new Vector3(0f, floorY, 0f)).Raycast(ray, out distance);
            point = hit ? ray.GetPoint(distance) : Vector3.zero;
            return hit;
        }
    }
}
