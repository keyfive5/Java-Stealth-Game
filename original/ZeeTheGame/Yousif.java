import greenfoot.*;
public class Yousif extends Actor {
    boolean deadLevel1 = false;
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    int l1direction = 0;
    GreenfootSound alertS = new GreenfootSound("mgs.mp3");
    alert alert = new alert();
    private int alertTimer = 60;
    boolean alertTimeUp = false;
    boolean inSight = false;
    int turnTimer = 120;
    public void act() {
        if(deadLevel1 == false){
            move(0); //yousif doesn't move, just turns
            if ( turnTimer > 0) {
                turnTimer--;
                if (turnTimer == 0) setRotation(getRotation() + 180); 
            }
            if (turnTimer == 0) {
                turnTimer = 120;
            }
            if (getRotation() == 180) {
                l1direction = 0;
            }
            if (getRotation() == 0) {
                l1direction = 1;
            }
        }
        //if zee stabs yousif, yousif dies
        if (isTouching(Zee.class) && Zee.stabbing == true) {
            tombstone.scale(60, 60);
            setImage(tombstone);
            Zee.stabbing = false;
            deadLevel1 = true;
            setRotation(0);
        }
        //areas where zee cant go where yousif is looking
        if (deadLevel1 == false && Zee.zeey > 90 && Zee.zeex > 250 && Zee.zeex < 430 && l1direction == 1 && Zee.zeey < 310) {
            alertS.play(); // Alert sound
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }
        //give zee some time to stab yousif if yousif sees zee
        if (inSight == true) {
            if ( alertTimer > 0) {
                alertTimer--;
                if (alertTimer == 0) alertTimeUp = true;
            }
            if   (deadLevel1 == false && alertTimeUp == true) {
                Greenfoot.setWorld(new Final());
            }
        }
        //If yousif dies, show endscreen and conclude game
        if (deadLevel1 == true) {
            inSight = false;
            getWorld().removeObject(alert);
            Greenfoot.delay(180);
            Greenfoot.setWorld(new Endscreen());
            Greenfoot.delay(180);
            Greenfoot.stop();
        }
    }

    public Yousif() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
        turn(180);
    }
}
