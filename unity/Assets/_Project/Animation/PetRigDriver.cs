// Drives Animation Rigging targets: head and eye gaze, head tilt, and paw placement on the floor.
using UnityEngine;
using UnityEngine.Animations.Rigging;

namespace KdmvPets.Pet
{
    public sealed class PetRigDriver : MonoBehaviour
    {
        [System.Serializable]
        public class Leg
        {
            public TwoBoneIKConstraint constraint;
            [Tooltip("The IK target. A child of the rig object, NOT of the paw.")]
            public Transform target;
            [Tooltip("Float curve in the clips, 1 while this paw is on the ground.")]
            public string plantedCurve = "FootFL";
            [System.NonSerialized] public bool locked;
            [System.NonSerialized] public Vector3 lockPoint;
        }

        [SerializeField] private Animator animator;
        [SerializeField] private PetAnimationController animationController;
        [SerializeField] private PetCursor cursor;

        [Header("Gaze")]
        [SerializeField] private Transform headBone;
        [SerializeField] private Transform headTarget;
        [SerializeField] private Transform eyeTarget;
        [SerializeField] private MultiAimConstraint headAim;
        [SerializeField] private MultiAimConstraint[] eyeAims;
        [SerializeField] private float headSmoothTime = 0.25f;
        [SerializeField] private float eyeSmoothTime = 0.05f;
        [SerializeField] private float maxGazeAngle = 100f;
        [SerializeField] private float gazeDepth = 0.6f;

        [Header("Head tilt (axis is the head bone's local forward; often Z)")]
        [SerializeField] private Vector3 tiltAxis = Vector3.forward;
        [SerializeField] private float tiltDegrees = 18f;
        [SerializeField] private float tiltSeconds = 1.2f;

        [Header("Feet")]
        [SerializeField] private Leg[] legs = new Leg[4];
        [Tooltip("The floor only. If this includes the pet's own colliders, paws snap to its body.")]
        [SerializeField] private LayerMask floorLayers = 0;
        [SerializeField] private float pawHeight = 0.05f;
        [SerializeField] private float rayHeight = 0.5f;
        [Tooltip("Used when the clips have no planted-paw curves.")]
        [SerializeField, Range(0f, 1f)] private float fallbackFootWeight = 0f;

        private Vector3 headVelocity, eyeVelocity;
        private float tilt, tiltVelocity, tiltUntil, tiltSign = 1f;
        private bool hasCurves;

        private void Start()
        {
            foreach (AnimatorControllerParameter p in animator.parameters)
                if (legs.Length > 0 && p.name == legs[0].plantedCurve) hasCurves = true;
        }

        public void TiltHead()
        {
            tiltSign = Random.value < 0.5f ? -1f : 1f;
            tiltUntil = Time.time + tiltSeconds;
        }

        // Update runs before animation is evaluated, so the rig uses these targets this frame.
        private void Update()
        {
            Gaze();
            Feet();
        }

        private void Gaze()
        {
            Vector3 ahead = headBone.position + transform.forward;
            Vector3 goal = ahead;
            bool looking = !animationController.IsLying && !animationController.IsEating
                && cursor.TryGetPointNear(headBone.position, gazeDepth, out goal);
            if (looking) looking = Vector3.Angle(transform.forward, goal - headBone.position) <= maxGazeAngle;
            if (!looking) goal = ahead;

            eyeTarget.position = Vector3.SmoothDamp(eyeTarget.position, goal, ref eyeVelocity, eyeSmoothTime);
            headTarget.position = Vector3.SmoothDamp(headTarget.position, goal, ref headVelocity, headSmoothTime);

            float weight = looking ? 1f : 0f;
            headAim.weight = Mathf.MoveTowards(headAim.weight, weight, Time.deltaTime * 3f);
            foreach (MultiAimConstraint eye in eyeAims)
                eye.weight = Mathf.MoveTowards(eye.weight, weight, Time.deltaTime * 8f);

            tilt = Mathf.SmoothDamp(tilt, Time.time < tiltUntil ? tiltSign * tiltDegrees : 0f, ref tiltVelocity, 0.15f);
            headAim.data.offset = tiltAxis * tilt;
        }

        private void Feet()
        {
            foreach (Leg leg in legs)
            {
                if (leg == null || leg.constraint == null) continue;
                Transform paw = leg.constraint.data.tip;
                float planted = hasCurves ? animator.GetFloat(leg.plantedCurve) : fallbackFootWeight;

                // Lock the paw where it landed until the clip lifts it: no foot sliding.
                if (planted > 0.5f && !leg.locked) { leg.locked = true; leg.lockPoint = paw.position; }
                else if (planted <= 0.5f) leg.locked = false;

                Vector3 point = leg.locked ? leg.lockPoint : paw.position;
                RaycastHit hit;
                if (Physics.Raycast(point + Vector3.up * rayHeight, Vector3.down, out hit, rayHeight * 2f, floorLayers))
                {
                    leg.target.position = hit.point + Vector3.up * pawHeight;
                    leg.constraint.weight = animationController.IsLying ? 0f : planted;
                }
                else leg.constraint.weight = 0f;
            }
        }
    }
}
