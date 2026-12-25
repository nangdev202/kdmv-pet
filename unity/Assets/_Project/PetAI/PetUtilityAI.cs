// Drives the brain and turns its decisions into movement and animation.
using UnityEngine;

namespace KdmvPets.Pet
{
    public sealed class PetUtilityAI : MonoBehaviour
    {
        [SerializeField] private BrainSettings settings = new BrainSettings();
        [SerializeField] private PetAnimationController animationController;
        [SerializeField] private PetCursor cursor;

        [Header("Roaming area on the floor")]
        [SerializeField] private Vector3 areaCentre = Vector3.zero;
        [SerializeField] private Vector2 areaSize = new Vector2(3f, 1.5f);

        [Header("Distances")]
        [SerializeField] private float cursorStopDistance = 0.6f;
        [SerializeField] private float foodStopDistance = 0.7f;

        public PetBrain Brain { get; private set; }

        private Transform food;
        private bool playRequested;
        private Vector3 wanderPoint;

        private void Awake()
        {
            Brain = new PetBrain(settings, System.Environment.TickCount);
            Brain.Changed += OnChanged;
            Brain.Ate += OnAte;
        }

        private void Start() => animationController.Play(Brain.Current, true);

        private void OnDestroy()
        {
            Brain.Changed -= OnChanged;
            Brain.Ate -= OnAte;
        }

        private void OnAte()
        {
            if (food != null) food.gameObject.SetActive(false);
            food = null;
        }

        /// <summary>Put a bowl in the scene; the pet walks over and eats it.</summary>
        public void OfferFood(Transform bowl) => food = bowl;

        public void RequestPlay() => playRequested = true;

        private void Update()
        {
            Brain.Tick(Time.deltaTime, new Senses
            {
                cursorMoving = cursor.IsMoving,
                foodAvailable = food != null,
                playRequested = playRequested,
                travellingToFood = Brain.Current == PetAction.Eat && !animationController.IsEating,
            });
            Steer();
        }

        private void Steer()
        {
            switch (Brain.Current)
            {
                case PetAction.Wander:
                    animationController.MoveTo(wanderPoint, 0.1f, false);
                    break;
                case PetAction.SeekCursor:
                    Vector3 point;
                    if (cursor.TryGetFloorPoint(areaCentre.y, out point))
                        animationController.MoveTo(Clamp(point), cursorStopDistance, false);
                    else animationController.Stop();
                    break;
                case PetAction.Eat:
                    // Walk there first; the eating clip starts on arrival.
                    bool arrived = food == null || animationController.MoveTo(food.position, foodStopDistance, false);
                    animationController.SetEating(arrived);
                    break;
                default:
                    animationController.Stop();
                    break;
            }
        }

        private void OnChanged(PetAction from, PetAction to)
        {
            if (from == PetAction.Eat) animationController.SetEating(false);
            if (from == PetAction.Play) playRequested = false;
            if (to == PetAction.Wander)
                wanderPoint = Clamp(areaCentre + new Vector3(Random.Range(-10f, 10f), 0f, Random.Range(-10f, 10f)));

            bool urgent = to == PetAction.Enjoy || to == PetAction.Play;
            animationController.Play(to, urgent);
        }

        private Vector3 Clamp(Vector3 p)
        {
            p.x = Mathf.Clamp(p.x, areaCentre.x - areaSize.x * 0.5f, areaCentre.x + areaSize.x * 0.5f);
            p.z = Mathf.Clamp(p.z, areaCentre.z - areaSize.y * 0.5f, areaCentre.z + areaSize.y * 0.5f);
            p.y = areaCentre.y;
            return p;
        }
    }
}
