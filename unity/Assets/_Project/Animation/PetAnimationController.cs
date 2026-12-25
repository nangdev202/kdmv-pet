// Owns the Animator: state crossfades with interruption rules, locomotion and layer weights.
// Transitions are driven from code (not drawn in the graph) so that any state can be left cleanly.
using UnityEngine;

namespace KdmvPets.Pet
{
    [RequireComponent(typeof(Animator))]
    public sealed class PetAnimationController : MonoBehaviour
    {
        [Header("Locomotion (match the speeds authored in the clips to avoid sliding)")]
        [SerializeField] private float walkSpeed = 0.6f;
        [SerializeField] private float runSpeed = 1.6f;
        [SerializeField] private float turnSpeed = 180f;
        [SerializeField] private float acceleration = 2.5f;
        [SerializeField] private float parameterDamping = 0.12f;

        [Header("Crossfade seconds")]
        [SerializeField] private float defaultFade = 0.3f;
        [SerializeField] private float lieDownFade = 0.5f;
        [SerializeField] private float urgentFade = 0.15f;
        [SerializeField] private float lieDownSeconds = 1.5f;

        [Header("Additive layers")]
        [SerializeField] private string tailLayer = "Tail";
        [SerializeField, Range(0f, 1f)] private float minTailWeight = 0.1f;

        private static readonly int MoveSpeed = Animator.StringToHash("MoveSpeed");
        private static readonly int TurnAngle = Animator.StringToHash("TurnAngle");
        private static readonly int TailRate = Animator.StringToHash("TailRate");
        private static readonly int Locomotion = Animator.StringToHash("Locomotion");
        private static readonly int Sit = Animator.StringToHash("Sit");
        private static readonly int LieDown = Animator.StringToHash("LieDown");
        private static readonly int Sleep = Animator.StringToHash("Sleep");
        private static readonly int Eat = Animator.StringToHash("Eat");
        private static readonly int PlayState = Animator.StringToHash("Play");
        private static readonly int Stretch = Animator.StringToHash("Stretch");

        private Animator animator;
        private int tailIndex;
        private int current, pending;
        private float pendingFade, speed, turn, sleepAt;

        public bool IsEating => current == Eat;
        public bool IsLying => current == LieDown || current == Sleep;
        public bool IsGrounded => current == Locomotion;

        private void Awake()
        {
            animator = GetComponent<Animator>();
            animator.applyRootMotion = false;
            tailIndex = animator.GetLayerIndex(tailLayer);
        }

        /// <param name="urgent">User-driven: interrupts even a transition that is in progress.</param>
        public void Play(PetAction action, bool urgent)
        {
            int state;
            switch (action)
            {
                case PetAction.Sit:
                case PetAction.Enjoy: state = Sit; break;
                case PetAction.Nap: state = LieDown; break;
                case PetAction.Play: state = PlayState; break;
                case PetAction.Stretch: state = Stretch; break;
                default: state = Locomotion; break; // Eat starts with a walk to the bowl
            }
            Request(state, urgent ? urgentFade : state == LieDown ? lieDownFade : defaultFade, urgent);
        }

        public void SetEating(bool on)
        {
            if (on) Request(Eat, defaultFade, false);
            else if (current == Eat) Request(Locomotion, defaultFade, false);
        }

        private void Request(int state, float fade, bool urgent)
        {
            pending = state == current ? 0 : state;
            pendingFade = fade;
            if (urgent) Apply();
        }

        private void Apply()
        {
            if (pending == 0) return;
            animator.CrossFadeInFixedTime(pending, pendingFade, 0);
            current = pending;
            pending = 0;
            if (current == LieDown) sleepAt = Time.time + lieDownSeconds;
        }

        /// <summary>Steer towards a point. Returns true on arrival. Only moves in the locomotion state.</summary>
        public bool MoveTo(Vector3 target, float stopDistance, bool run)
        {
            Vector3 to = target - transform.position;
            to.y = 0f;
            float distance = to.magnitude;
            if (distance <= stopDistance)
            {
                Stop();
                return true;
            }
            float angle = Vector3.SignedAngle(transform.forward, to, Vector3.up);
            turn = Mathf.Clamp(angle / 90f, -1f, 1f);
            if (current != Locomotion) return false;

            transform.Rotate(0f, Mathf.Clamp(angle, -turnSpeed * Time.deltaTime, turnSpeed * Time.deltaTime), 0f);
            float facing = Mathf.Clamp01(Mathf.Cos(angle * Mathf.Deg2Rad)); // turn first, then stride
            float wanted = (run ? runSpeed : walkSpeed) * facing;
            speed = Mathf.MoveTowards(speed, wanted, acceleration * Time.deltaTime);
            transform.position += transform.forward * (speed * Time.deltaTime);
            return false;
        }

        public void Stop()
        {
            turn = 0f;
            speed = Mathf.MoveTowards(speed, 0f, acceleration * Time.deltaTime);
        }

        private void Update()
        {
            // Unity blends only two states at once, so a relaxed change waits for the current fade to end.
            if (!animator.IsInTransition(0)) Apply();
            if (current == LieDown && pending == 0 && Time.time >= sleepAt) Request(Sleep, lieDownFade, false);

            // MoveSpeed: 0 idle, 0.5 walk, 1 run.
            float normalized = speed <= walkSpeed
                ? 0.5f * speed / walkSpeed
                : 0.5f + 0.5f * Mathf.InverseLerp(walkSpeed, runSpeed, speed);
            animator.SetFloat(MoveSpeed, normalized, parameterDamping, Time.deltaTime);
            animator.SetFloat(TurnAngle, turn, parameterDamping, Time.deltaTime);
        }

        /// <summary>Tail wags harder and faster when the pet is happy and rested.</summary>
        public void SetMood(float happiness, float energy)
        {
            if (tailIndex < 0) return;
            float liveliness = Mathf.Clamp01(happiness) * Mathf.Clamp01(0.3f + energy);
            float weight = IsLying ? 0f : Mathf.Lerp(minTailWeight, 1f, liveliness);
            animator.SetLayerWeight(tailIndex, Mathf.MoveTowards(animator.GetLayerWeight(tailIndex), weight, Time.deltaTime));
            animator.SetFloat(TailRate, Mathf.Lerp(0.6f, 1.8f, liveliness));
        }
    }
}
