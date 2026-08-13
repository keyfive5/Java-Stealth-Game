import greenfoot.*;
public class enemy42 extends Actor {
    boolean deadLevel21 = false;
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    int l21direction = 0;
    GreenfootSound alertS = new GreenfootSound("mgs.mp3");
    alert alert = new alert();
    boolean inSight = false;
    private int alertTimer = 60;
    boolean alertTimeUp = false;
    int turnTimer = 120;
    public void act() {
        if (deadLevel21 == false){
            if (getRotation() == 0) {
                l21direction = 1;
            }
            if (getRotation() == 180) {
                l21direction = 0;
            }
            if (isTouching(Zee.class) && Zee.stabbing == true){
                tombstone.scale(60, 60);
                setImage(tombstone);
                Zee.stabbing = false;
                deadLevel21 = true;
                setRotation(0);
            }
        }

        if ( turnTimer > 0) {
            turnTimer--;
            if (turnTimer == 0) setRotation(getRotation() + 180); 
        }

        if (turnTimer == 0) {
            turnTimer = 120;
        }

        if(l21direction == 1 && Zee.zeex >= getX() && Zee.zeey < 370 && Zee.zeey > 210 && deadLevel21 == false && Zee.zeex < 1000){
            alertS.play(); // Alert sound
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }

        if(l21direction == 0 && Zee.zeex <= getX() && Zee.zeey < 370 && Zee.zeey > 210 && deadLevel21 == false && Zee.zeex > 530){
            alertS.play(); // Alert sound
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }

        if (inSight == true) {
            if ( alertTimer > 0) {
                alertTimer--;
                if (alertTimer == 0) alertTimeUp = true;
            }
            if   (deadLevel21 == false && alertTimeUp == true){
                Greenfoot.setWorld(new Level4());
            }
        }
        
        if (deadLevel21 == true) {
            setRotation(0);
            inSight = false;
            getWorld().removeObject(alert);
        }
    }
    
    public enemy42() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
        setRotation(180);
    }
}
