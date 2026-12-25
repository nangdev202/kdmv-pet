// Blinks (blendshape), ear twitches (additive layer) and mood weighting of the tail.
using UnityEngine;

namespace KdmvPets.Pet
{
    public sealed class PetSecondaryMotion : MonoBehaviour
    {
        [SerializeField] private Animator animator;
        [SerializeField] private PetAnimationController animationController;
        [SerializeField] private PetUtilityAI ai;

        [Header("Blinking")]
        [SerializeField] private SkinnedMeshRenderer face;
        [SerializeField] private string blinkShape = "Blink";
        [SerializeField] private Vector2 blinkInterval = new Vector2(2f, 6f);
        [SerializeField] private float blinkSeconds = 0.16f;
        [SerializeField, Range(0f, 1f)] private float doubleBlinkChance = 0.15f;

        [Header("Ears")]
        [SerializeField] private string earLayer = "Ears";
        [SerializeField] private Vector2 twitchInterval = new Vector2(1.5f, 5f);

        private static readonly int Twitch = Animator.StringToHash("Twitch");
        private int blinkIndex = -1, earIndex = -1;
        private float nextBlink, blinkTime = -1f, nextTwitch;

        private void Start()
        {
            if (face != null && face.sharedMesh != null) blinkIndex = face.sharedMesh.GetBlendShapeIndex(blinkShape);
            earIndex = animator.GetLayerIndex(earLayer);
            nextBlink = Time.time + 1f;
            nextTwitch = Time.time + 2f;
        }

        // After the Animator, so the blink is not overwritten by clip curves.
        private void LateUpdate()
        {
            PetNeeds needs = ai.Brain.Needs;
            animationController.SetMood(needs.affection, needs.energy);

            if (Time.time >= nextBlink)
            {
                blinkTime = 0f;
                nextBlink = Time.time + (Random.value < doubleBlinkChance ? 0.3f : Random.Range(blinkInterval.x, blinkInterval.y));
            }
            if (blinkIndex >= 0)
            {
                bool asleep = ai.Brain.Current == PetAction.Nap;
                float lid = 0f;
                if (blinkTime >= 0f)
                {
                    blinkTime += Time.deltaTime;
                    lid = Mathf.Sin(Mathf.Clamp01(blinkTime / blinkSeconds) * Mathf.PI); // close, then open
                    if (blinkTime >= blinkSeconds) blinkTime = -1f;
                }
                face.SetBlendShapeWeight(blinkIndex, (asleep ? 1f : lid) * 100f);
            }

            if (earIndex >= 0 && Time.time >= nextTwitch)
            {
                animator.CrossFadeInFixedTime(Twitch, 0.05f, earIndex);
                nextTwitch = Time.time + Random.Range(twitchInterval.x, twitchInterval.y);
            }
        }
    }
}
