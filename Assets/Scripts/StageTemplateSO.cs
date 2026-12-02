using UnityEngine;

[CreateAssetMenu(fileName = "StageTemplateSO", menuName = "Scriptable Objects/StageTemplateSO")]
public class StageTemplateSO : ScriptableObject
{
    public string StageName;
    public string StageDescription;
    public int SceneIndex;
    [SerializeReference]
    public Effects[]  StageEffects;
}
