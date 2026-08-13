import greenfoot.*;
public class enemy32 extends Actor {
    boolean deadLevel21 = false;
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    int l21direction = 1;
    GreenfootSound alertS = new GreenfootSound("mgs.mp3");
    int speed = 2;
    alert alert = new alert();
    boolean inSight = false;
    private int alertTimer = 60;
    boolean alertTimeUp = false;
    public void act() {
        if (deadLevel21 == false){

            if (isTouching(Zee.class) && Zee.stabbing == true){
                tombstone.scale(60, 60);
                setImage(tombstone);
                Zee.stabbing = false;
                deadLevel21 = true;
                setRotation(0);
                
            }
        }

        if(Zee.zeex > 635 && Zee.zeey > getY() && deadLevel21 == false && Zee.zeex < 821){
            alertS.play(); // Alert sound
            speed = 0;
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }

        if (inSight == true) {
            if ( alertTimer > 0) {
                alertTimer--;
                if (alertTimer == 0) alertTimeUp = true;
            }
            if   (deadLevel21 == false && alertTimeUp == true){
                Greenfoot.setWorld(new Level3());
            }
        }
        
        if (deadLevel21 == true) {
            inSight = false;
            getWorld().removeObject(alert);
        }
    }
    
    public enemy32() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
        setRotation(90);
    }
}
