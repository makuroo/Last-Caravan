using UnityEngine;

[System.Serializable]
public struct EventChoice
{
    public string ChoiceName;
    
    [SerializeReference]
    public Effects[] Effects;
}

[CreateAssetMenu(fileName = "EventCardSO", menuName = "Scriptable Objects/EventCardSO")]
public class EventCardSO : ScriptableObject
{
    [SerializeField] private string eventName;
    [SerializeField] private string eventDescription;
    [SerializeField] EventChoice[] eventChoices;
}
