using UnityEngine;

[System.Serializable]
public abstract class Effects
{
    public virtual void ApplyEffect(RunController controller) { }
    
    public virtual void RemoveEffect(RunController controller) { }
    
    public virtual string GetDescription() => string.Empty;
}
