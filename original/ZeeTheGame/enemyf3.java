import greenfoot.*;
public class enemyf3 extends Actor {
    boolean deadLevel1 = false;
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    GreenfootSound alertS = new GreenfootSound("mgs.mp3");
    alert alert = new alert();
    private int alertTimer = 60;
    boolean alertTimeUp = false;
    boolean inSight = false;
    public void act() {
        if (isTouching(Zee.class) && Zee.stabbing == true){
            tombstone.scale(60, 60);
            setImage(tombstone);
            Zee.stabbing = false;
            deadLevel1 = true;
            setRotation(0);
        }
        
        if (deadLevel1 == false && Zee.zeey < getY() && Zee.zeex > 900 && Zee.zeex < 1000) {
            alertS.play(); // Alert sound
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }
        
        if (inSight == true) {
            if ( alertTimer > 0) {
                alertTimer--;
                if (alertTimer == 0) alertTimeUp = true;
            }
            if   (deadLevel1 == false && alertTimeUp == true){
                Greenfoot.setWorld(new Final());
            }
        }
        
        if (deadLevel1 == true) {
            inSight = false;
            getWorld().removeObject(alert);
        }
    }

    public enemyf3() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
        turn(-90);
    }
}
