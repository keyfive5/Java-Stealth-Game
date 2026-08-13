import greenfoot.*;
public class enemyf2 extends Actor {
    boolean deadLevel1 = false;
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    int l1direction = 1;
    GreenfootSound alertS = new GreenfootSound("mgs.mp3");
    alert alert = new alert();
    private int alertTimer = 60;
    boolean alertTimeUp = false;
    boolean inSight = false;
    int turnTimer = 180;
    public void act() {
        if(deadLevel1 == false){
            move(0);
            if ( turnTimer > 0) {
                turnTimer--;
                if (turnTimer == 0) setRotation(getRotation() + 180); 
            }
            if (turnTimer == 0) {
                turnTimer = 180;
            }
            if (getRotation() == 180) {
                l1direction = 0;
            }
            if (getRotation() == 0) {
                l1direction = 1;
            }
        }

        if (isTouching(Zee.class) && Zee.stabbing == true){
            tombstone.scale(60, 60);
            setImage(tombstone);
            Zee.stabbing = false;
            deadLevel1 = true;
            setRotation(0);
        }

        if (deadLevel1 == false && Zee.zeey > 600 && Zee.zeex > getX() && Zee.zeex < 1170 && l1direction == 1) {
            alertS.play(); // Alert sound
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }
        
        if (deadLevel1 == false && Zee.zeey > 600 && Zee.zeex > 100 && Zee.zeex < getX() && l1direction == 0) {
            alertS.play(); // Alert sound
            inSight = true;
            getWorld().addObject(alert, getX(), getY() - 80);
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

    public enemyf2() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
        turn(180);
    }
}
