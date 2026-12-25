// Petting by drag strokes on head or back, taps, and feeding.
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;

namespace KdmvPets.Pet
{
    public sealed class PetInteractionController : MonoBehaviour
    {
        [SerializeField] private PetCursor cursor;
        [SerializeField] private PetUtilityAI ai;
        [SerializeField] private PetRigDriver rig;
        [SerializeField] private LayerMask petLayers = ~0;

        [Header("Petting")]
        [SerializeField] private float strokePixels = 60f;
        [SerializeField] private float strokeCooldown = 0.25f;
        [SerializeField] private float tapPixels = 8f;

        [Header("Feeding")]
        [SerializeField] private GameObject bowl;
        [SerializeField] private Transform bowlSpawn;

        [Header("Hooks for particles and sound")]
        public UnityEvent<Vector3> onStroke = new UnityEvent<Vector3>();

        private bool pressed;
        private Vector2 last;
        private float travelled, total, nextStroke;

        /// <summary>Wire to a HUD button.</summary>
        public void Feed()
        {
            bowl.transform.position = bowlSpawn.position;
            bowl.SetActive(true);
            ai.OfferFood(bowl.transform);
        }

        /// <summary>Wire to a HUD button.</summary>
        public void Call()
        {
            ai.Brain.Wake();
            rig.TiltHead();
        }

        private void Update()
        {
            Mouse mouse = Mouse.current;
            if (mouse == null) return;
            Vector2 position = cursor.ScreenPosition;

            if (mouse.leftButton.wasPressedThisFrame)
            {
                bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
                RaycastHit hit;
                pressed = !overUi && TryHit(out hit, out _);
                last = position;
                travelled = total = 0f;
            }
            if (!pressed) return;

            float moved = Vector2.Distance(position, last);
            last = position;
            travelled += moved;
            total += moved;

            if (mouse.leftButton.isPressed && travelled >= strokePixels && Time.time >= nextStroke)
            {
                RaycastHit hit;
                PetBodyPart part;
                if (TryHit(out hit, out part) && part != null && part.region != PetBodyPart.Region.Other)
                    Stroke(hit.point, part.region);
                travelled = 0f;
            }
            if (mouse.leftButton.wasReleasedThisFrame)
            {
                if (total < tapPixels) rig.TiltHead();
                pressed = false;
            }
        }

        private void Stroke(Vector3 point, PetBodyPart.Region region)
        {
            nextStroke = Time.time + strokeCooldown;
            ai.Brain.Petted();
            if (region == PetBodyPart.Region.Head) rig.TiltHead();
            onStroke.Invoke(point);
        }

        private bool TryHit(out RaycastHit hit, out PetBodyPart part)
        {
            part = null;
            Physics.SyncTransforms();
            Ray ray = cursor.Camera.ScreenPointToRay(cursor.ScreenPosition);
            if (!Physics.Raycast(ray, out hit, 100f, petLayers, QueryTriggerInteraction.Collide)) return false;
            part = hit.collider.GetComponent<PetBodyPart>();
            return true;
        }
    }
}
