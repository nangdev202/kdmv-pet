// Tools > Desktop Pet > Build Animator Controller.
// Select the folder holding your clips first. Clips are matched by name (case-insensitive);
// missing ones leave empty states that you can fill in afterwards.
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEngine;

namespace KdmvPets.Pet.Editor
{
    public static class PetAnimatorBuilder
    {
        private const string Output = "Assets/_Project/Animation/Pet.controller";

        [MenuItem("Tools/Desktop Pet/Build Animator Controller")]
        public static void Build()
        {
            string folder = AssetDatabase.GetAssetPath(Selection.activeObject);
            if (!AssetDatabase.IsValidFolder(folder))
            {
                Debug.LogError("[DesktopPet] Select the folder with the animation clips first.");
                return;
            }
            if (AssetDatabase.LoadAssetAtPath<AnimatorController>(Output) != null
                && !EditorUtility.DisplayDialog("Desktop Pet", "Replace the existing Pet.controller?", "Replace", "Cancel"))
                return;

            var clips = new Dictionary<string, AnimationClip>(System.StringComparer.OrdinalIgnoreCase);
            foreach (string guid in AssetDatabase.FindAssets("t:AnimationClip", new[] { folder }))
                foreach (AnimationClip clip in AssetDatabase.LoadAllAssetsAtPath(AssetDatabase.GUIDToAssetPath(guid))
                             .OfType<AnimationClip>().Where(c => !c.name.StartsWith("__preview")))
                    clips[clip.name] = clip;
            AnimationClip Clip(string name) => clips.TryGetValue(name, out AnimationClip c) ? c : null;

            AnimatorController controller = AnimatorController.CreateAnimatorControllerAtPath(Output);
            foreach (string name in new[] { "MoveSpeed", "TurnAngle", "TailRate", "FootFL", "FootFR", "FootRL", "FootRR" })
                controller.AddParameter(name, AnimatorControllerParameterType.Float);

            // Base layer. X = turn (-1..1), Y = speed (0 idle, 0.5 walk, 1 run).
            BlendTree tree;
            AnimatorState locomotion = controller.CreateBlendTreeInController("Locomotion", out tree, 0);
            // Cartesian, not Directional: the two axes are different quantities (turning and speed).
            tree.blendType = BlendTreeType.FreeformCartesian2D;
            tree.blendParameter = "TurnAngle";
            tree.blendParameterY = "MoveSpeed";
            var motions = new (string clip, float x, float y)[]
            {
                ("Idle", 0f, 0f), ("TurnLeft", -1f, 0f), ("TurnRight", 1f, 0f),
                ("Walk", 0f, 0.5f), ("WalkLeft", -1f, 0.5f), ("WalkRight", 1f, 0.5f),
                ("Run", 0f, 1f), ("RunLeft", -1f, 1f), ("RunRight", 1f, 1f),
            };
            foreach (var m in motions)
                if (Clip(m.clip) != null) tree.AddChild(Clip(m.clip), new Vector2(m.x, m.y));

            AnimatorStateMachine machine = controller.layers[0].stateMachine;
            machine.defaultState = locomotion;
            foreach (string name in new[] { "Sit", "LieDown", "Sleep", "Eat", "Play", "Stretch" })
                machine.AddState(name).motion = Clip(name);

            AddLoopLayer(controller, "Breathing", Clip("Breathe"), null, 1f);
            AddLoopLayer(controller, "Tail", Clip("TailWag"), "TailRate", 0.3f);

            AnimatorStateMachine ears = AddLayer(controller, "Ears", 1f);
            AnimatorState empty = ears.AddState("Empty");
            ears.defaultState = empty;
            AnimatorState twitch = ears.AddState("Twitch");
            twitch.motion = Clip("EarTwitch");
            AnimatorStateTransition back = twitch.AddTransition(empty);
            back.hasExitTime = true;
            back.exitTime = 1f;
            back.duration = 0.1f;

            AssetDatabase.SaveAssets();
            Debug.Log($"[DesktopPet] Built {Output} from {clips.Count} clips. " +
                      "Assign avatar masks to the Tail and Ears layers, and set additive reference poses.");
        }

        private static void AddLoopLayer(AnimatorController c, string name, AnimationClip clip, string speedParameter, float weight)
        {
            AnimatorState state = AddLayer(c, name, weight).AddState(name);
            state.motion = clip;
            if (speedParameter == null) return;
            state.speedParameterActive = true;
            state.speedParameter = speedParameter;
        }

        private static AnimatorStateMachine AddLayer(AnimatorController controller, string name, float weight)
        {
            var machine = new AnimatorStateMachine { name = name, hideFlags = HideFlags.HideInHierarchy };
            AssetDatabase.AddObjectToAsset(machine, controller);
            controller.AddLayer(new AnimatorControllerLayer
            {
                name = name,
                defaultWeight = weight,
                blendingMode = AnimatorLayerBlendingMode.Additive,
                stateMachine = machine,
            });
            return machine;
        }
    }
}
