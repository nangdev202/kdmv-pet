// Adds N shell materials to the pet's renderer and sways them with its movement.
// The furry surface must be the mesh's LAST submesh: Unity redraws that one for extra materials.
using UnityEngine;

namespace KdmvPets.Pet
{
    public sealed class FurShells : MonoBehaviour
    {
        [SerializeField] private Renderer target;
        [SerializeField] private Material furMaterial;
        [SerializeField, Range(4, 48)] private int shells = 24;
        [Tooltip("A hip or chest bone: its motion drags the fur.")]
        [SerializeField] private Transform motionSource;

        [Header("Sway (world units at the strand tip)")]
        [SerializeField] private float gravity = 0.004f;
        [SerializeField] private float inertia = 0.012f;
        [SerializeField] private float windStrength = 0.003f;
        [SerializeField] private float windSpeed = 1.6f;
        [SerializeField] private float stiffness = 90f;
        [SerializeField] private float damping = 10f;
        [SerializeField] private float maxSway = 0.02f;

        private static readonly int Layer = Shader.PropertyToID("_Layer");
        private static readonly int Force = Shader.PropertyToID("_FurForce");

        private Material[] instances;
        private Material[] original;
        private Vector3 lastPosition, sway, swayVelocity;

        private void OnEnable()
        {
            original = target.sharedMaterials;
            var all = new Material[original.Length + shells];
            original.CopyTo(all, 0);
            instances = new Material[shells];
            for (int i = 0; i < shells; i++)
            {
                instances[i] = new Material(furMaterial);
                instances[i].SetFloat(Layer, (i + 1f) / shells); // start above the skin: no z-fighting
                all[original.Length + i] = instances[i];
            }
            target.sharedMaterials = all;
            lastPosition = motionSource.position;
        }

        private void OnDisable()
        {
            target.sharedMaterials = original;
            foreach (Material m in instances) Destroy(m);
        }

        private void LateUpdate()
        {
            float dt = Mathf.Min(Time.deltaTime, 1f / 30f);
            if (dt <= 0f) return;
            Vector3 velocity = (motionSource.position - lastPosition) / dt;
            lastPosition = motionSource.position;

            float gust = Mathf.PerlinNoise(Time.time * windSpeed, 0f) - 0.5f;
            Vector3 wanted = Vector3.down * gravity - velocity * inertia + Vector3.right * (gust * windStrength * 2f);
            wanted = Vector3.ClampMagnitude(wanted, maxSway);
            swayVelocity += ((wanted - sway) * stiffness - swayVelocity * damping) * dt; // damped spring
            sway += swayVelocity * dt;

            foreach (Material m in instances) m.SetVector(Force, sway);
        }
    }
}
